using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.Tokens;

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
        _app.MapGet("/api/auth/.well-known/jwks.json", (Delegate)Answer);
        _app.MapGet("/other/jwks.json", () => Results.Json(new { keys = PublicJwks }));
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

    private IEnumerable<PublicJwk> PublicJwks => PublishedKeys.Select(key => key.PublicJwk);

    private async Task<IResult> Answer(HttpContext context)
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
            case CoreApiFailure.NoAnswer:
                await Task.Delay(Timeout.Infinite, context.RequestAborted);
                return Results.Empty;
            case CoreApiFailure.TooLarge:
                return Results.Json(new { keys = PublicJwks, padding = new string(' ', 70 * 1024) });
            case CoreApiFailure.Redirect:
                return Results.Redirect("/other/jwks.json");
            case CoreApiFailure.PointNotOnTheCurve:
                return Results.Json(new { keys = PublishedKeys.Select(key => key.PublicJwk with { X = Base64UrlEncoder.Encode(new byte[32]) }) });
            case CoreApiFailure.ShortCoordinate:
                return Results.Json(new { keys = PublishedKeys.Select(key => key.PublicJwk with { Y = "AAAA" }) });
            case CoreApiFailure.NotBase64:
                return Results.Json(new { keys = PublishedKeys.Select(key => key.PublicJwk with { X = "%%%" }) });
            default:
                return Results.Json(new { keys = PublicJwks });
        }
    }
}

public enum CoreApiFailure
{
    DroppedConnection,
    ServerError,
    NotJson,
    NoKeys,
    NoAnswer,
    TooLarge,
    Redirect,
    PointNotOnTheCurve,
    ShortCoordinate,
    NotBase64,
}
