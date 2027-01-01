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
    public async Task Model_has_no_changes_without_a_migration()
    {
        await using var api = new SocialChatApi(coreApi, server);
        await using var scope = api.Services.CreateAsyncScope();

        Assert.False(scope.ServiceProvider.GetRequiredService<SocialChatDbContext>().Database.HasPendingModelChanges());
    }

    private Task<object?> ExecuteAsync(string sql) => PostgresServer.ExecuteAsync(server.ServiceConnectionString, sql);
}
