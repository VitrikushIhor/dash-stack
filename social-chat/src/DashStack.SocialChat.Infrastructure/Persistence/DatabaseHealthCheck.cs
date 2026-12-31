using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace DashStack.SocialChat.Infrastructure.Persistence;

internal sealed class DatabaseHealthCheck(SocialChatDbContext dbContext) : IHealthCheck
{
    // Runs a query because opening a pooled connection does not reach a database that has gone away.
    public async Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        await dbContext.Database.ExecuteSqlRawAsync("SELECT 1", cancellationToken);
        return HealthCheckResult.Healthy();
    }
}
