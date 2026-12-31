using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>The key set endpoint of core-api on a real port.</summary>
public sealed class CoreApi : IAsyncLifetime
{
    private readonly WebApplication _app;
    private int _requests;

    public CoreApi()
    {
        var builder = WebApplication.CreateSlimBuilder();
        builder.WebHost.UseUrls("http://127.0.0.1:0");
        builder.Logging.ClearProviders();
        _app = builder.Build();
        _app.MapGet("/api/auth/.well-known/jwks.json", Answer);
        PublishedKeys = [Key];
    }

    internal SigningKey Key { get; } = new("key-1");

    internal IReadOnlyList<SigningKey> PublishedKeys { get; set; }

    public CoreApiFailure? Failure { get; set; }

    public int Requests => Volatile.Read(ref _requests);

    public string KeySetUrl => $"{_app.Urls.Single()}/api/auth/.well-known/jwks.json";

    public async ValueTask InitializeAsync() => await _app.StartAsync();

    public async ValueTask DisposeAsync()
    {
        await _app.DisposeAsync();
        Key.Dispose();
    }

    private IResult Answer(HttpContext context)
    {
        Interlocked.Increment(ref _requests);
        switch (Failure)
        {
            case CoreApiFailure.DroppedConnection:
                context.Abort();
                return Results.Empty;
            case CoreApiFailure.ServerError:
                return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
            case CoreApiFailure.NotJson:
                return Results.Text("<html>Bad gateway</html>");
            case CoreApiFailure.NoKeys:
                return Results.Json(new { keys = Array.Empty<object>() });
            default:
                return Results.Json(new { keys = PublishedKeys.Select(key => key.PublicJwk) });
        }
    }
}

public enum CoreApiFailure
{
    DroppedConnection,
    ServerError,
    NotJson,
    NoKeys,
}
