using Microsoft.Extensions.Options;

namespace DashStack.SocialChat.Api.Hubs;

/// <summary>
/// Rejects a hub request without an allowed Origin. Browsers do not apply CORS to a WebSocket, and the built-in
/// check of WebSocketOptions lets a request without Origin through.
/// </summary>
internal sealed class HubOriginCheck(RequestDelegate next, IOptions<HubAccessOptions> options)
{
    public Task InvokeAsync(HttpContext context)
    {
        if (!context.IsHubRequest() || IsAllowed(context.Request))
        {
            return next(context);
        }

        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return Task.CompletedTask;
    }

    private bool IsAllowed(HttpRequest request) =>
        request.Headers.Origin is [{ } origin] && options.Value.AllowedOrigins.Contains(origin);
}
