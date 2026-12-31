using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Npgsql;

namespace DashStack.SocialChat.Infrastructure.Persistence;

/// <summary>
/// Opens its own connection with short timeouts. A pooled connection to a database that accepts TCP but
/// does not answer waits for the timeouts of Npgsql, and cancelling the check does not end that wait.
/// </summary>
internal sealed class DatabaseHealthCheck(IConfiguration configuration) : IHealthCheck
{
    private const int TimeoutSeconds = 2;

    public async Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        var connectionString = DatabaseConnectionString.Read(configuration);
        connectionString.Pooling = false;
        connectionString.Timeout = TimeoutSeconds;
        connectionString.CommandTimeout = TimeoutSeconds;

        await using var connection = new NpgsqlConnection(connectionString.ConnectionString);
        await connection.OpenAsync(cancellationToken);
        await using var command = new NpgsqlCommand("SELECT 1", connection);
        await command.ExecuteScalarAsync(cancellationToken);

        return HealthCheckResult.Healthy();
    }
}
