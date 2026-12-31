using System.Net;
using DashStack.SocialChat.Infrastructure;
using DashStack.SocialChat.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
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
    public async Task Model_has_no_changes_without_a_migration()
    {
        await using var api = new SocialChatApi(coreApi, server);
        await using var scope = api.Services.CreateAsyncScope();

        Assert.False(scope.ServiceProvider.GetRequiredService<SocialChatDbContext>().Database.HasPendingModelChanges());
    }
}
