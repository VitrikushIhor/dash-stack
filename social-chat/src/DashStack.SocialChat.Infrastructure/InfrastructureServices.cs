using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Infrastructure.Persistence;
using DashStack.SocialChat.Infrastructure.Persistence.Profiles;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace DashStack.SocialChat.Infrastructure;

public static class InfrastructureServices
{
    /// <summary>Tag of the health checks that must pass before the service receives traffic.</summary>
    public const string ReadyTag = "ready";

    public static IServiceCollection AddInfrastructure(this IServiceCollection services)
    {
        // The connection string is read on first use: the build starts the host without a database
        // to write the OpenAPI document.
        services.AddDbContext<SocialChatDbContext>((provider, options) => options
            .UseNpgsql(DatabaseConnectionString.Read(provider.GetRequiredService<IConfiguration>()).ConnectionString)
            .UseSnakeCaseNamingConvention());

        services.AddSingleton(TimeProvider.System);
        services.AddScoped<IProfileRepository, ProfileRepository>();

        services.AddHealthChecks().AddCheck<DatabaseHealthCheck>("database", tags: [ReadyTag]);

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
}
