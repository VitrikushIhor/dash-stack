using DotNet.Testcontainers.Builders;
using Npgsql;
using Testcontainers.PostgreSql;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>A PostgreSQL server that already holds a core database, set up by the same script as Docker Compose.</summary>
public sealed class PostgresServer : IAsyncLifetime
{
    public const string CoreDatabase = "core";
    public const string ServiceDatabase = "social_chat";
    public const string ServicePassword = "it's a; test=password";

    private const string ServiceUser = "social_chat";
    private const string ScriptPath = "/tmp/ensure-database.sh";

    private readonly PostgreSqlContainer _container = new PostgreSqlBuilder("postgres:15-alpine")
        .WithDatabase(CoreDatabase)
        .WithUsername("core_admin")
        .WithPassword("core_admin")
        .WithEnvironment("SOCIAL_CHAT_DB_PASSWORD", ServicePassword)
        // Connects from the host. The default check runs inside the container, and on a busy machine the forwarded
        // port can still drop connections after it.
        .WithWaitStrategy(Wait.ForUnixContainer().UntilDatabaseIsAvailable(NpgsqlFactory.Instance))
        .Build();

    // Kept, because Docker does not tell the port of a paused container.
    private string _adminConnectionString = "";

    public string ServiceConnectionString => ServiceConnectionStringFor(ServiceDatabase);

    public async ValueTask InitializeAsync()
    {
        await _container.StartAsync();
        _adminConnectionString = _container.GetConnectionString();
        await ExecuteAsync(_adminConnectionString, "CREATE TABLE core_data (id int)");

        var script = await File.ReadAllBytesAsync(Path.Combine(AppContext.BaseDirectory, "ensure-database.sh"));
        await _container.CopyAsync(script, ScriptPath);
        await EnsureServiceDatabaseAsync();
    }

    public async Task EnsureServiceDatabaseAsync()
    {
        var result = await _container.ExecAsync(["sh", ScriptPath]);
        Assert.True(result.ExitCode == 0, result.Stderr);
    }

    public Task StopAsync() => _container.StopAsync();

    /// <summary>The server still accepts TCP connections but does not answer.</summary>
    public Task PauseAsync() => _container.PauseAsync();

    public Task UnpauseAsync() => _container.UnpauseAsync();

    public string ServiceConnectionStringFor(string database) =>
        new NpgsqlConnectionStringBuilder(_adminConnectionString)
        {
            Database = database,
            Username = ServiceUser,
            Password = ServicePassword,
        }.ConnectionString;

    public static async Task<object?> ExecuteAsync(string connectionString, string sql)
    {
        await using var connection = new NpgsqlConnection(connectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        return await command.ExecuteScalarAsync();
    }

    public ValueTask DisposeAsync() => _container.DisposeAsync();
}
