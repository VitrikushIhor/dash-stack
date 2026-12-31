using Microsoft.Net.Http.Headers;

namespace DashStack.SocialChat.Api;

/// <summary>What a request body may be, for every endpoint.</summary>
internal static class RequestBodyLimits
{
    private const int MaxBytes = 64 * 1024;

    public static void AddRequestBodyLimits(this WebApplicationBuilder builder) =>
        builder.WebHost.ConfigureKestrel(options => options.Limits.MaxRequestBodySize = MaxBytes);

    /// <summary>JSON is always UTF-8. The framework answers 500 to any charset that it cannot read, also to a quoted one.</summary>
    public static void UseUtf8Bodies(this WebApplication app) => app.Use((context, next) =>
    {
        if (MediaTypeHeaderValue.TryParse(context.Request.ContentType, out var type)
            && type.Charset.HasValue
            && !type.Charset.Equals("utf-8", StringComparison.OrdinalIgnoreCase))
        {
            context.Response.StatusCode = StatusCodes.Status415UnsupportedMediaType;
            return Task.CompletedTask;
        }

        return next(context);
    });
}
