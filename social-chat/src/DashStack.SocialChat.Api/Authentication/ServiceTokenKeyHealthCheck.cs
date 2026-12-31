using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace DashStack.SocialChat.Api.Authentication;

/// <summary>Without keys the service rejects everyone, so it must not receive traffic.</summary>
internal sealed class ServiceTokenKeyHealthCheck(ServiceTokenKeySet keySet) : IHealthCheck
{
    public Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken cancellationToken = default) =>
        Task.FromResult(keySet.Keys.Count > 0
            ? HealthCheckResult.Healthy()
            : HealthCheckResult.Unhealthy("There are no service token keys from core-api."));
}
