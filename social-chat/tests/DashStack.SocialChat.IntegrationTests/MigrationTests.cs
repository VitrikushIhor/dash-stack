using System.Net;
using DashStack.SocialChat.Infrastructure;
using DashStack.SocialChat.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class MigrationTests(PostgresServer server) : IClassFixture<PostgresServer>
{
    [Fact]
    public async Task Migrations_run_only_in_their_own_step()
    {
        await using var api = new SocialChatApi(server.ServiceConnectionString);
        await using var scope = api.Services.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<SocialChatDbContext>().Database;

        var ready = await api.CreateClient().GetAsync("/health/ready", TestContext.Current.CancellationToken);
        Assert.Equal(HttpStatusCode.OK, ready.StatusCode);
        Assert.Empty(await database.GetAppliedMigrationsAsync(TestContext.Current.CancellationToken));

        await api.Services.MigrateDatabaseAsync(TestContext.Current.CancellationToken);

        Assert.NotEmpty(database.GetMigrations());
        Assert.Equal(
            database.GetMigrations(),
            await database.GetAppliedMigrationsAsync(TestContext.Current.CancellationToken));
    }

    [Fact]
    public async Task Model_has_no_changes_without_a_migration()
    {
        await using var api = new SocialChatApi(server.ServiceConnectionString);
        await using var scope = api.Services.CreateAsyncScope();

        Assert.False(scope.ServiceProvider.GetRequiredService<SocialChatDbContext>().Database.HasPendingModelChanges());
    }
}
