using System.Diagnostics;
using System.Net;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class HealthTests : IAsyncLifetime
{
    private readonly PostgresServer _database = new();
    private readonly CoreApi _coreApi = new();

    public async ValueTask InitializeAsync()
    {
        await _database.InitializeAsync();
        await _coreApi.InitializeAsync();
    }

    public async ValueTask DisposeAsync()
    {
        await _coreApi.DisposeAsync();
        await _database.DisposeAsync();
    }

    [Fact]
    public async Task Ready_follows_the_database_and_live_does_not()
    {
        await using var api = new SocialChatApi(_coreApi, _database);
        using var client = api.CreateClient();
        await Eventually.IsTrueAsync(() => IsHealthyAsync(client, "/health/ready"));
        Assert.True(await IsHealthyAsync(client, "/health/live"));

        await _database.StopAsync();

        Assert.True(await IsHealthyAsync(client, "/health/live"));
        Assert.False(await IsHealthyAsync(client, "/health/ready"));
    }

    [Fact]
    public async Task Ready_fails_quickly_when_the_database_accepts_connections_but_does_not_answer()
    {
        await using var api = new SocialChatApi(_coreApi, _database);
        using var client = api.CreateClient();
        await Eventually.IsTrueAsync(() => IsHealthyAsync(client, "/health/ready"));

        await _database.PauseAsync();
        var watch = Stopwatch.StartNew();
        var isHealthyWhilePaused = await IsHealthyAsync(client, "/health/ready");
        var elapsed = watch.Elapsed;
        await _database.UnpauseAsync();

        Assert.False(isHealthyWhilePaused);
        Assert.InRange(elapsed, TimeSpan.Zero, TimeSpan.FromSeconds(5));
        Assert.True(await IsHealthyAsync(client, "/health/ready"));
    }

    [Fact]
    public async Task Service_starts_when_the_database_accepts_connections_but_does_not_answer()
    {
        await _database.PauseAsync();
        try
        {
            // Waiting for the database would take the 120 seconds of its timeout.
            await using var api = await Task.Run(() => new SocialChatApi(_coreApi, _database), TestContext.Current.CancellationToken)
                .WaitAsync(TimeSpan.FromSeconds(10), TestContext.Current.CancellationToken);
            using var client = api.CreateClient();

            Assert.True(await IsHealthyAsync(client, "/health/live"));
        }
        finally
        {
            await _database.UnpauseAsync();
        }
    }

    [Fact]
    public async Task Ready_waits_for_the_first_keys_and_survives_a_later_core_api_outage()
    {
        _coreApi.Failure = CoreApiFailure.DroppedConnection;
        await using var api = new SocialChatApi(_coreApi, _database, new Dictionary<string, string>
        {
            ["ServiceToken:MinimumRefreshInterval"] = "00:00:00.1",
            ["ServiceToken:RefreshInterval"] = "00:00:00.1",
        });
        using var client = api.CreateClient();
        await WaitForReadsAsync();
        Assert.True(await IsHealthyAsync(client, "/health/live"));
        Assert.False(await IsHealthyAsync(client, "/health/ready"));

        _coreApi.Failure = null;
        await Eventually.IsTrueAsync(() => IsHealthyAsync(client, "/health/ready"));

        _coreApi.Failure = CoreApiFailure.DroppedConnection;
        await WaitForReadsAsync();
        Assert.True(await IsHealthyAsync(client, "/health/ready"));
    }

    private Task WaitForReadsAsync()
    {
        var requests = _coreApi.Requests;
        return Eventually.IsTrueAsync(() => Task.FromResult(_coreApi.Requests > requests + 2));
    }

    private static async Task<bool> IsHealthyAsync(HttpClient client, string path)
    {
        using var response = await client.GetAsync(path, TestContext.Current.CancellationToken);
        Assert.True(response.StatusCode is HttpStatusCode.OK or HttpStatusCode.ServiceUnavailable, $"Unexpected {response.StatusCode}.");
        return response.StatusCode == HttpStatusCode.OK;
    }
}
