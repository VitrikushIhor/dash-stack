using Microsoft.AspNetCore.HttpLogging;

namespace DashStack.SocialChat.Api.Observability;

/// <summary>
/// Structured logs without tokens, keys and message text. Framework loggers that write the query string,
/// raw request lines, hub arguments or encryption keys have a minimum level that configuration cannot lower.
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
        // Debug: the error of a frame that is not JSON, with a part of the frame.
        ["Microsoft.AspNetCore.SignalR.HubConnectionHandler"] = LogLevel.Information,
        // Debug: the encryption keys as they are in the database.
        ["Microsoft.AspNetCore.DataProtection.EntityFrameworkCore.EntityFrameworkCoreXmlRepository"] = LogLevel.Information,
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

    // A rule for the provider beats one without, then the longest category wins, then the last rule. So the minimum
    // is added last for every provider that configuration names, and longer wildcard rules are removed first.
    internal static void ApplyMinimumLevels(LoggerFilterOptions options)
    {
        string?[] providers = [null, .. options.Rules.Select(rule => rule.ProviderName).OfType<string>().Distinct()];

        foreach (var (category, minimum) in MinimumLevels)
        {
            foreach (var rule in options.Rules.Where(rule => IsLongerWildcard(rule.CategoryName, category)).ToList())
            {
                options.Rules.Remove(rule);
            }

            foreach (var provider in providers)
            {
                options.Rules.Add(new LoggerFilterRule(provider, category, minimum, filter: null));
            }
        }
    }

    // "Some.Category*" also matches "Some.Category" and is longer.
    private static bool IsLongerWildcard(string? pattern, string category) =>
        pattern?.Split('*') is [var prefix, var suffix]
        && pattern.Length > category.Length
        && category.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)
        && category.EndsWith(suffix, StringComparison.OrdinalIgnoreCase);
}
