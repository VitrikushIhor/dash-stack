using DashStack.SocialChat.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace DashStack.SocialChat.Infrastructure;

public static class InfrastructureServices
{
    /// <summary>Tag of the health checks that must pass before the service receives traffic.</summary>
    public const string ReadyTag = "ready";

    private const string ConnectionStringName = "SocialChat";
    private static readonly TimeSpan DatabaseCheckTimeout = TimeSpan.FromSeconds(3);

    public static IServiceCollection AddInfrastructure(this IServiceCollection services)
    {
        services.AddDbContext<SocialChatDbContext>((provider, options) => options
            .UseNpgsql(GetConnectionString(provider))
            .UseSnakeCaseNamingConvention());

        services.AddHealthChecks().AddCheck<DatabaseHealthCheck>(
            "database",
            failureStatus: null,
            tags: [ReadyTag],
            timeout: DatabaseCheckTimeout);

        return services;
    }

    public static async Task MigrateDatabaseAsync(
        this IServiceProvider services,
        CancellationToken cancellationToken = default)
    {
        await using var scope = services.CreateAsyncScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<SocialChatDbContext>();
        await dbContext.Database.MigrateAsync(cancellationToken);
    }

    // Read on first use, not at registration: the build starts the host without a database to write the OpenAPI document.
    private static string GetConnectionString(IServiceProvider provider)
    {
        var connectionString = provider.GetRequiredService<IConfiguration>().GetConnectionString(ConnectionStringName)
            ?? throw new InvalidOperationException($"Connection string '{ConnectionStringName}' is not configured.");

        // The image has no Kerberos library, and trying to load it prints plain text between the JSON logs.
        return new NpgsqlConnectionStringBuilder(connectionString)
        {
            GssEncryptionMode = GssEncryptionMode.Disable,
        }.ConnectionString;
    }
}
