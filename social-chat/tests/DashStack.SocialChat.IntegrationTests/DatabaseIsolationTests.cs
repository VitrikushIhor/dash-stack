using Npgsql;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class DatabaseIsolationTests(PostgresServer server) : IClassFixture<PostgresServer>
{
    [Fact]
    public async Task Service_user_cannot_connect_to_the_core_database()
    {
        var error = await Assert.ThrowsAsync<PostgresException>(() => PostgresServer.ExecuteAsync(
            server.ServiceConnectionStringFor(PostgresServer.CoreDatabase),
            "SELECT 1"));

        Assert.Equal(PostgresErrorCodes.InsufficientPrivilege, error.SqlState);
    }

    [Fact]
    public async Task Service_user_has_no_administrator_rights()
    {
        var isPrivileged = await PostgresServer.ExecuteAsync(
            server.ServiceConnectionString,
            "SELECT rolsuper OR rolcreatedb OR rolcreaterole FROM pg_roles WHERE rolname = current_user");

        Assert.Equal(false, isPrivileged);
    }

    [Fact]
    public async Task Preparing_the_database_again_keeps_its_data()
    {
        await PostgresServer.ExecuteAsync(
            server.ServiceConnectionString,
            "CREATE TABLE kept AS SELECT 42 AS value");

        await server.EnsureServiceDatabaseAsync();

        Assert.Equal(42, await PostgresServer.ExecuteAsync(server.ServiceConnectionString, "SELECT value FROM kept"));
    }
}
