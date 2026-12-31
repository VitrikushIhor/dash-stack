using Microsoft.Extensions.Options;

namespace DashStack.SocialChat.Api.Authentication;

/// <summary>
/// Reads the keys at start and then regularly, so a removed key stops working and a new one is known before its
/// first token. The service does not wait for core-api to start.
/// </summary>
internal sealed class ServiceTokenKeyRefresher(
    ServiceTokenKeySet keySet,
    IOptions<ServiceTokenOptions> options,
    TimeProvider time) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            var isRead = await keySet.RefreshAsync().WaitAsync(stoppingToken);
            var pause = isRead ? options.Value.RefreshInterval : options.Value.MinimumRefreshInterval;
            await Task.Delay(pause, time, stoppingToken);
        }
    }
}
