using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Application.Groups;
using DashStack.SocialChat.Application.Partners;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Application.Requests;
using DashStack.SocialChat.Infrastructure.Persistence;
using DashStack.SocialChat.Infrastructure.Persistence.Conversations;
using DashStack.SocialChat.Infrastructure.Persistence.Groups;
using DashStack.SocialChat.Infrastructure.Persistence.Partners;
using DashStack.SocialChat.Infrastructure.Persistence.Profiles;
using DashStack.SocialChat.Infrastructure.Persistence.Requests;
using Microsoft.AspNetCore.DataProtection;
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
        services.AddScoped<IPartnerRepository, PartnerRepository>();
        services.AddSingleton<IPartnerCursors, PartnerCursors>();
        services.AddScoped<IRequestRepository, RequestRepository>();
        services.AddSingleton<IRequestCursors, RequestCursors>();
        services.AddScoped<IConversationRepository, ConversationRepository>();
        services.AddScoped<IConversationReader, ConversationReader>();
        services.AddSingleton<IConversationCursors, ConversationCursors>();
        services.AddScoped<IMessageRepository, MessageRepository>();
        services.AddScoped<IReadMarkRepository, ReadMarkRepository>();
        services.AddScoped<IGroupRepository, GroupRepository>();
        services.AddScoped<IGroupReader, GroupReader>();
        services.AddSingleton<IInviteCursors, InviteCursors>();

        services.AddHealthChecks().AddCheck<DatabaseHealthCheck>("database", tags: [ReadyTag]);

        return services;
    }

    /// <summary>
    /// Keeps the keys that encrypt cursors in the database. The default is a folder of the container: a restart
    /// would break every cursor, and another instance could not read it. They are read on first use.
    /// </summary>
    public static IServiceCollection AddSharedEncryptionKeys(this IServiceCollection services)
    {
        services.AddDataProtection().SetApplicationName("social-chat").PersistKeysToDbContext<SocialChatDbContext>();

        // The framework would read the keys before the service listens, so a database that does not answer would also take
        // down /health/live. The type is internal; Single fails at start if a new version renames it.
        services.Remove(services.Single(service => service.ImplementationType?.Name == "DataProtectionHostedService"));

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
