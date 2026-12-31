using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR;

namespace DashStack.SocialChat.Api.Hubs;

internal static class HubEndpoints
{
    public static void AddHubs(this IServiceCollection services)
    {
        services.AddOptions<HubAccessOptions>()
            .BindConfiguration(HubAccessOptions.SectionName)
            .Validate(options => options.IsValid(), $"'{HubAccessOptions.SectionName}' needs AllowedOrigins such as https://example.com, without a path.");

        services.AddSingleton<IUserIdProvider, TokenUserIdProvider>();
        services.AddSignalR().AddJsonProtocol(options => options.PayloadSerializerOptions.Converters.Add(
            new JsonStringEnumConverter(JsonNamingPolicy.SnakeCaseUpper)));
    }

    public static void MapHubs(this IEndpointRouteBuilder endpoints)
    {
        endpoints.MapHub<ChatHub>("/hubs/chat", options =>
        {
            options.Transports = HttpTransportType.WebSockets;
            options.CloseOnAuthenticationExpiration = true;
        });
    }

    /// <summary>True when routing chose a hub, so the answer cannot differ from the real path rules.</summary>
    public static bool IsHubRequest(this HttpContext context) =>
        context.GetEndpoint()?.Metadata.GetMetadata<HubMetadata>() is not null;
}
