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
    public async Task Introductions_become_read_and_no_other_message_does()
    {
        await using var api = new SocialChatApi(coreApi, server);
        await using var scope = api.Services.CreateAsyncScope();
        var migrator = scope.ServiceProvider.GetRequiredService<SocialChatDbContext>().GetService<IMigrator>();
        await migrator.MigrateAsync("AddMessages", TestContext.Current.CancellationToken);
        await migrator.MigrateAsync("MarkIntroductionsAsRead", TestContext.Current.CancellationToken);
        await migrator.MigrateAsync("AddMessages", TestContext.Current.CancellationToken);
        // 1 has only its introduction, 2 has more messages, 3 is empty, 4 lost its introduction and starts with a usual
        // message, 5 is a group that starts with a system message.
        await ExecuteAsync(
            """
            INSERT INTO conversations (id, kind, title, user_low_id, user_high_id, last_seq, last_message_at, created_at)
            SELECT ('00000000-0000-7000-8000-00000000000' || n)::uuid, kind, title, low, high, last_seq, CASE WHEN last_seq > 0 THEN now() END, now()
            FROM (VALUES
                (1, 'DIRECT', NULL, 'anna', 'ben', 1),
                (2, 'DIRECT', NULL, 'anna', 'carl', 3),
                (3, 'DIRECT', NULL, 'anna', 'dora', 0),
                (4, 'DIRECT', NULL, 'anna', 'emma', 2),
                (5, 'GROUP', 'Film club', NULL, NULL, 2)) AS chats (n, kind, title, low, high, last_seq);

            INSERT INTO conversation_members (conversation_id, user_id, kind, role, joined_seq, last_read_seq)
            SELECT id, unnest(ARRAY[coalesce(user_low_id, 'anna'), coalesce(user_high_id, 'ben')]), kind, 'MEMBER', 0, 0 FROM conversations;

            INSERT INTO messages (id, conversation_id, seq, kind, sender_id, client_message_id, body, created_at)
            SELECT
                gen_random_uuid(), id, seq,
                CASE WHEN kind = 'GROUP' AND seq = 1 THEN 'SYSTEM' ELSE 'TEXT' END,
                coalesce(user_high_id, 'ben'),
                CASE WHEN seq > 1 OR user_high_id = 'emma' THEN gen_random_uuid() END,
                'Hello', now()
            FROM conversations, generate_series(1, last_seq) AS seq;
            """);
        const string marks =
            """
            SELECT string_agg(concat_ws('|', right(conversation_id::text, 1), user_id, last_read_seq), ' ' ORDER BY conversation_id, user_id)
            FROM conversation_members
            """;

        await migrator.MigrateAsync("MarkIntroductionsAsRead", TestContext.Current.CancellationToken);
        Assert.Equal("1|anna|1 1|ben|1 2|anna|1 2|carl|1 3|anna|0 3|dora|0 4|anna|0 4|emma|0 5|anna|0 5|ben|0", await ExecuteAsync(marks));

        await ExecuteAsync("UPDATE conversation_members SET last_read_seq = 3 WHERE user_id = 'carl'");
        await migrator.MigrateAsync("AddMessages", TestContext.Current.CancellationToken);
        await migrator.MigrateAsync(cancellationToken: TestContext.Current.CancellationToken);
        Assert.Equal("1|anna|1 1|ben|1 2|anna|1 2|carl|3 3|anna|0 3|dora|0 4|anna|0 4|emma|0 5|anna|0 5|ben|0", await ExecuteAsync(marks));
        // For the other tests of this class, in any order.
        await migrator.MigrateAsync("0", TestContext.Current.CancellationToken);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Members_get_the_time_of_joining_from_their_chat_and_group_tables_come_and_go(bool hasRows)
    {
        await using var api = new SocialChatApi(coreApi, server);
        await using var scope = api.Services.CreateAsyncScope();
        var migrator = scope.ServiceProvider.GetRequiredService<SocialChatDbContext>().GetService<IMigrator>();
        await migrator.MigrateAsync("MarkIntroductionsAsRead", TestContext.Current.CancellationToken);
        if (hasRows)
        {
            await ExecuteAsync(
                """
                INSERT INTO profiles SELECT id, id, NULL, NULL, NULL, true, true, now() FROM unnest(ARRAY['anna', 'ben']) AS id;
                INSERT INTO conversations (id, kind, user_low_id, user_high_id, last_seq, created_at)
                VALUES ('00000000-0000-7000-8000-000000000001', 'DIRECT', 'anna', 'ben', 0, '2026-12-31 10:00:00.123456Z'), ('00000000-0000-7000-8000-000000000002', 'DIRECT', 'anna', 'gone', 0, '2026-12-31 11:00:00Z');
                INSERT INTO conversation_members (conversation_id, user_id, kind, role, joined_seq, last_read_seq)
                SELECT id, unnest(ARRAY[user_low_id, user_high_id]), 'DIRECT', 'MEMBER', 0, 0 FROM conversations;
                """);
        }

        const string members = "SELECT string_agg(concat_ws('|', user_id, m.kind, role, joined_at = created_at), ' ' ORDER BY c.id, user_id) FROM conversation_members m JOIN conversations c ON c.id = conversation_id";
        object expected = hasRows ? "anna|DIRECT|MEMBER|t ben|DIRECT|MEMBER|t anna|DIRECT|MEMBER|t gone|DIRECT|MEMBER|t" : DBNull.Value;

        await migrator.MigrateAsync("AddGroups", TestContext.Current.CancellationToken);
        Assert.Equal(expected, await ExecuteAsync(members));
        await ExecuteAsync(
            """
            INSERT INTO profiles VALUES ('carl', 'Carl', NULL, NULL, NULL, true, true, now());
            INSERT INTO conversations (id, kind, title, last_seq, created_at) VALUES ('00000000-0000-7000-8000-000000000003', 'GROUP', 'Film club', 0, now());
            INSERT INTO conversation_members (conversation_id, user_id, kind, role, joined_seq, last_read_seq) VALUES ('00000000-0000-7000-8000-000000000003', 'anna', 'GROUP', 'OWNER', 0, 0);
            INSERT INTO group_invites (id, conversation_id, inviter_id, invitee_id, status, created_at, expires_at) VALUES (gen_random_uuid(), '00000000-0000-7000-8000-000000000003', 'anna', 'carl', 'PENDING', now(), now() + interval '336 hours');
            INSERT INTO group_actions (id, user_id, action, created_at) VALUES (gen_random_uuid(), 'anna', 'CREATE', now());
            """);

        await migrator.MigrateAsync("MarkIntroductionsAsRead", TestContext.Current.CancellationToken);
        Assert.Equal(DBNull.Value, await ExecuteAsync("SELECT coalesce(to_regclass('group_invites'), to_regclass('group_actions'))::text"));
        Assert.Equal(hasRows ? 5L : 1L, await ExecuteAsync("SELECT count(*) FROM conversation_members"));

        await migrator.MigrateAsync(cancellationToken: TestContext.Current.CancellationToken);
        Assert.Equal(expected, await ExecuteAsync($"{members} WHERE c.kind = 'DIRECT'"));
        Assert.Equal("anna OWNER t", await ExecuteAsync("SELECT concat_ws(' ', user_id, role, joined_at = created_at) FROM conversation_members m JOIN conversations c ON c.id = conversation_id WHERE c.kind = 'GROUP'"));
        // For the other tests of this class, in any order.
        await migrator.MigrateAsync("0", TestContext.Current.CancellationToken);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task System_messages_keep_their_places_when_what_they_say_goes_away(bool hasRows)
    {
        const string messages = "SELECT string_agg(concat_ws('|', seq, kind, sender_id, body), ' ' ORDER BY seq) FROM messages";
        await using var api = new SocialChatApi(coreApi, server);
        await using var scope = api.Services.CreateAsyncScope();
        var migrator = scope.ServiceProvider.GetRequiredService<SocialChatDbContext>().GetService<IMigrator>();
        await migrator.MigrateAsync("AddGroups", TestContext.Current.CancellationToken);
        if (hasRows)
        {
            await ExecuteAsync(
                """
                INSERT INTO conversations (id, kind, title, last_seq, last_message_at, created_at) VALUES ('00000000-0000-7000-8000-000000000004', 'GROUP', 'Film club', 1, now(), now());
                INSERT INTO messages (id, conversation_id, seq, kind, sender_id, client_message_id, body, created_at)
                VALUES (gen_random_uuid(), '00000000-0000-7000-8000-000000000004', 1, 'TEXT', 'anna', gen_random_uuid(), 'Hello', now());
                """);
        }

        await migrator.MigrateAsync("AddSystemMessages", TestContext.Current.CancellationToken);
        Assert.Equal(hasRows ? "1|TEXT|anna|Hello" : DBNull.Value, await ExecuteAsync(messages));
        Assert.Equal(0L, await ExecuteAsync("SELECT count(*) FROM messages WHERE event IS NOT NULL OR subject_id IS NOT NULL"));
        if (hasRows)
        {
            await ExecuteAsync(
                """
                INSERT INTO messages (id, conversation_id, seq, kind, sender_id, body, created_at, event, subject_id)
                SELECT gen_random_uuid(), id, seq, 'SYSTEM', 'anna', body, now(), event, subject_id
                FROM conversations, (VALUES (2, 'RENAMED', 'Book club', NULL), (3, 'REMOVED', NULL, 'ben')) AS said (seq, event, body, subject_id)
                """);
        }

        object expected = hasRows ? "1|TEXT|anna|Hello 2|SYSTEM|anna|Book club 3|SYSTEM|anna" : DBNull.Value;
        await migrator.MigrateAsync("AddGroups", TestContext.Current.CancellationToken);
        Assert.Equal(0L, await ExecuteAsync("SELECT count(*) FROM information_schema.columns WHERE table_name = 'messages' AND column_name IN ('event', 'subject_id')"));
        Assert.Equal(expected, await ExecuteAsync(messages));

        await migrator.MigrateAsync("AddSystemMessages", TestContext.Current.CancellationToken);
        Assert.Equal(expected, await ExecuteAsync(messages));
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
