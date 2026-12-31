using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.HttpLogging;

namespace DashStack.SocialChat.Api.Health;

internal static class HealthEndpoints
{
    public static void MapHealthEndpoints(this IEndpointRouteBuilder endpoints, string readyTag)
    {
        // Live says only that the process answers, so an outage of the database or core-api does not restart the service.
        endpoints.MapHealthChecks("/health/live", new HealthCheckOptions { Predicate = _ => false })
            .AllowAnonymous()
            .WithHttpLogging(HttpLoggingFields.None);
        endpoints.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = check => check.Tags.Contains(readyTag) })
            .AllowAnonymous()
            .WithHttpLogging(HttpLoggingFields.None);
    }
}
