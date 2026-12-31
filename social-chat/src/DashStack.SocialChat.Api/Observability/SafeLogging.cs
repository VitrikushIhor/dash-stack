using Microsoft.AspNetCore.HttpLogging;

namespace DashStack.SocialChat.Api.Observability;

/// <summary>
/// Structured logs without tokens and message text. Framework loggers that write the query string,
/// raw request lines or hub arguments have a minimum level that configuration cannot lower.
/// </summary>
internal static class SafeLogging
{
    private static readonly Dictionary<string, LogLevel> MinimumLevels = new()
    {
        // Information: the full URL, with access_token of the hub.
        ["Microsoft.AspNetCore.Hosting.Diagnostics"] = LogLevel.Warning,
        // Debug: the raw request line of a malformed request.
        ["Microsoft.AspNetCore.Server.Kestrel.BadRequests"] = LogLevel.Information,
        // Debug: hub method arguments, which are message text.
        ["Microsoft.AspNetCore.SignalR.Internal.DefaultHubDispatcher"] = LogLevel.Information,
    };

    public static void AddSafeLogging(this WebApplicationBuilder builder)
    {
        builder.Logging.AddJsonConsole(options =>
        {
            options.IncludeScopes = true;
            options.UseUtcTimestamp = true;
            options.TimestampFormat = "yyyy-MM-ddTHH:mm:ss.fffZ";
        });

        builder.Services.PostConfigure<LoggerFilterOptions>(ApplyMinimumLevels);

        builder.Services.AddHttpLogging(options =>
        {
            options.CombineLogs = true;
            options.LoggingFields = HttpLoggingFields.RequestMethod
                | HttpLoggingFields.RequestPath
                | HttpLoggingFields.ResponseStatusCode
                | HttpLoggingFields.Duration;
        });
    }

    // The last rule with the same provider and category wins, and a rule with a provider name beats one without.
    // So the minimum is added at the end, once for every provider that configuration names.
    internal static void ApplyMinimumLevels(LoggerFilterOptions options)
    {
        string?[] providers = [null, .. options.Rules.Select(rule => rule.ProviderName).OfType<string>().Distinct()];

        foreach (var (category, minimum) in MinimumLevels)
        {
            foreach (var provider in providers)
            {
                options.Rules.Add(new LoggerFilterRule(provider, category, minimum, filter: null));
            }
        }
    }
}
