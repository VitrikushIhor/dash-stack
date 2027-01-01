using System.Globalization;
using System.Net;
using DashStack.SocialChat.Infrastructure;
using DashStack.SocialChat.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class MigrationTests(PostgresServer server, CoreApi coreApi)
    : IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    [Fact]
    public async Task Migrations_run_only_in_their_own_step()
    {
        await using var api = new SocialChatApi(coreApi, server);
        await using var scope = api.Services.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<SocialChatDbContext>().Database;

        using var client = api.CreateClient();
        await Eventually.IsTrueAsync(async () =>
        {
            using var response = await client.GetAsync("/health/ready", TestContext.Current.CancellationToken);
            return response.StatusCode == HttpStatusCode.OK;
        });
        Assert.Empty(await database.GetAppliedMigrationsAsync(TestContext.Current.CancellationToken));

        await api.Services.MigrateDatabaseAsync(TestContext.Current.CancellationToken);

        Assert.NotEmpty(database.GetMigrations());
        Assert.Equal(
            database.GetMigrations(),
            await database.GetAppliedMigrationsAsync(TestContext.Current.CancellationToken));
    }

    [Fact]
    public async Task Request_tables_come_and_go_without_touching_profiles()
    {
        await using var api = new SocialChatApi(coreApi, server);
        await using var scope = api.Services.CreateAsyncScope();
        var migrator = scope.ServiceProvider.GetRequiredService<SocialChatDbContext>().GetService<IMigrator>();
        await migrator.MigrateAsync("AddPartnerSearch", TestContext.Current.CancellationToken);
        await ExecuteAsync("INSERT INTO profiles VALUES ('anna', 'Anna', NULL, NULL, NULL, true, true, now()), ('ben', 'Ben', NULL, NULL, NULL, true, true, now())");
        const string insert =
            """
            INSERT INTO chat_requests (id, sender_id, recipient_id, intro, status, created_at, expires_at)
            VALUES (gen_random_uuid(), 'ben', 'anna', 'Long enough text', 'PENDING', now(), now() + interval '336 hours')
            """;

        await migrator.MigrateAsync(cancellationToken: TestContext.Current.CancellationToken);
        await ExecuteAsync(insert);
        Assert.Equal("anna,ben", await ExecuteAsync("SELECT user_low_id || ',' || user_high_id FROM chat_requests"));

        await migrator.MigrateAsync("AddPartnerSearch", TestContext.Current.CancellationToken);
        Assert.Equal(DBNull.Value, await ExecuteAsync("SELECT coalesce(to_regclass('chat_requests'), to_regclass('conversations'), to_regclass('conversation_members'))::text"));

        await migrator.MigrateAsync(cancellationToken: TestContext.Current.CancellationToken);
        await ExecuteAsync(insert);
        Assert.Equal(2L, await ExecuteAsync("SELECT count(*) FROM profiles"));
        // For the other tests of this class, in any order.
        await migrator.MigrateAsync("0", TestContext.Current.CancellationToken);
    }

    [Fact]
    public async Task Introductions_become_first_messages_of_chats_that_already_exist()
    {
        await using var api = new SocialChatApi(coreApi, server);
        await using var scope = api.Services.CreateAsyncScope();
        var migrator = scope.ServiceProvider.GetRequiredService<SocialChatDbContext>().GetService<IMigrator>();
        await migrator.MigrateAsync("AddChatRequests", TestContext.Current.CancellationToken);
        // Anna asked Ben, Carl asked Anna, and the request of the third chat is gone with the profile of its sender.
        await ExecuteAsync(
            """
            INSERT INTO profiles
            SELECT id, id, NULL, NULL, NULL, true, true, now() FROM unnest(ARRAY['anna', 'ben', 'carl']) AS id;

            INSERT INTO conversations (id, kind, user_low_id, user_high_id, last_seq, created_at) VALUES
                ('00000000-0000-7000-8000-000000000001', 'DIRECT', 'anna', 'ben', 0, '2026-12-31 10:00:00.123456Z'),
                ('00000000-0000-7000-8000-000000000002', 'DIRECT', 'anna', 'carl', 0, '2026-12-31 11:00:00Z'),
                ('00000000-0000-7000-8000-000000000003', 'DIRECT', 'anna', 'gone', 0, '2026-12-31 12:00:00Z');

            INSERT INTO conversation_members (conversation_id, user_id, kind, role, joined_seq, last_read_seq)
            SELECT id, unnest(ARRAY[user_low_id, user_high_id]), 'DIRECT', 'MEMBER', 0, 0 FROM conversations;

            INSERT INTO chat_requests (id, sender_id, recipient_id, intro, status, created_at, expires_at, conversation_id)
            SELECT gen_random_uuid(), sender, recipient, 'Hello, it is ' || sender, status, '2026-12-30Z', '2026-12-30Z'::timestamptz + interval '336 hours', chat::uuid
            FROM (VALUES
                ('anna', 'ben', 'ACCEPTED', '00000000-0000-7000-8000-000000000001'),
                ('carl', 'anna', 'ACCEPTED', '00000000-0000-7000-8000-000000000002'),
                ('ben', 'anna', 'DECLINED', NULL),
                ('ben', 'carl', 'PENDING', NULL)) AS requests (sender, recipient, status, chat);
            """);
        const string chats =
            """
            SELECT string_agg(concat_ws('|', right(c.id::text, 1), last_seq, last_message_at = c.created_at, seq, m.kind, sender_id, body, m.created_at = c.created_at, client_message_id), E'\n' ORDER BY c.id)
            FROM conversations c LEFT JOIN messages m ON m.conversation_id = c.id
            """;
        const string expected = "1|1|t|1|TEXT|anna|Hello, it is anna|t\n2|1|t|1|TEXT|carl|Hello, it is carl|t\n3|0";

        await migrator.MigrateAsync("AddMessages", TestContext.Current.CancellationToken);
        Assert.Equal(expected, await ExecuteAsync(chats));
        var id = (Guid)(await ExecuteAsync("SELECT id FROM messages WHERE sender_id = 'anna'"))!;
        Assert.Equal(7, id.Version);
        Assert.Equal(DateTimeOffset.Parse("2026-12-31T10:00:00.123Z", CultureInfo.InvariantCulture).ToUnixTimeMilliseconds(), Convert.ToInt64(id.ToString("N")[..12], 16));

        await migrator.MigrateAsync("AddChatRequests", TestContext.Current.CancellationToken);
        Assert.Equal(3L, await ExecuteAsync("SELECT count(*) FROM conversations WHERE last_seq = 0 AND last_message_at IS NULL"));

        await migrator.MigrateAsync(cancellationToken: TestContext.Current.CancellationToken);
        Assert.Equal(expected, await ExecuteAsync(chats));
        // For the other tests of this class, in any order.
        await migrator.MigrateAsync("0", TestContext.Current.CancellationToken);
    }

    [Fact]
    public async Task Model_has_no_changes_without_a_migration()
    {
        await using var api = new SocialChatApi(coreApi, server);
        await using var scope = api.Services.CreateAsyncScope();

        Assert.False(scope.ServiceProvider.GetRequiredService<SocialChatDbContext>().Database.HasPendingModelChanges());
    }

    private Task<object?> ExecuteAsync(string sql) => PostgresServer.ExecuteAsync(server.ServiceConnectionString, sql);
}
