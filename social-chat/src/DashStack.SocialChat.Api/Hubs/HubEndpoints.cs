using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR;

namespace DashStack.SocialChat.Api.Hubs;

internal static class HubEndpoints
{
    // The longest message has 24 KB when a client writes every emoji as \uXXXX. A larger call closes the connection.
    private const long MaxCallBytes = 32 * 1024;

    public static void AddHubs(this IServiceCollection services)
    {
        services.AddOptions<HubAccessOptions>()
            .BindConfiguration(HubAccessOptions.SectionName)
            .Validate(options => options.IsValid(), $"'{HubAccessOptions.SectionName}' needs AllowedOrigins such as https://example.com, without a path.");

        services.AddSingleton<IUserIdProvider, TokenUserIdProvider>();
        services.AddSignalR(options => options.MaximumReceiveMessageSize = MaxCallBytes).AddJsonProtocol(options => options.PayloadSerializerOptions.Converters.Add(
            new JsonStringEnumConverter(JsonNamingPolicy.SnakeCaseUpper)));
    }

    public static void MapHubs(this IEndpointRouteBuilder endpoints)
    {
        endpoints.MapHub<ChatHub>("/hubs/chat", options =>
        {
            options.Transports = HttpTransportType.WebSockets;
            options.CloseOnAuthenticationExpiration = true;
        }).Add(CloseNegotiation);
    }

    // Clients connect without negotiation, so several instances need no sticky sessions.
    private static void CloseNegotiation(EndpointBuilder endpoint)
    {
        if (endpoint.Metadata.OfType<NegotiateMetadata>().Any())
        {
            endpoint.RequestDelegate = context =>
            {
                context.Response.StatusCode = StatusCodes.Status404NotFound;
                return Task.CompletedTask;
            };
        }
    }

    /// <summary>True when routing chose a hub, so the answer cannot differ from the real path rules.</summary>
    public static bool IsHubRequest(this HttpContext context) =>
        context.GetEndpoint()?.Metadata.GetMetadata<HubMetadata>() is not null;
}
