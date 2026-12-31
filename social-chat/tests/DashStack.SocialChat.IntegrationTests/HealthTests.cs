using System.Diagnostics;
using System.Net;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class HealthTests
{
    [Fact]
    public async Task Ready_follows_the_database_and_live_does_not()
    {
        await using var server = new PostgresServer();
        await server.InitializeAsync();
        await using var api = new SocialChatApi(server);
        using var client = api.CreateClient();

        Assert.Equal(HttpStatusCode.OK, await GetStatusAsync(client, "/health/live"));
        Assert.Equal(HttpStatusCode.OK, await GetStatusAsync(client, "/health/ready"));

        await server.StopAsync();

        Assert.Equal(HttpStatusCode.OK, await GetStatusAsync(client, "/health/live"));
        Assert.Equal(HttpStatusCode.ServiceUnavailable, await GetStatusAsync(client, "/health/ready"));
    }

    [Fact]
    public async Task Ready_fails_quickly_when_the_database_accepts_connections_but_does_not_answer()
    {
        await using var server = new PostgresServer();
        await server.InitializeAsync();
        await using var api = new SocialChatApi(server);
        using var client = api.CreateClient();
        Assert.Equal(HttpStatusCode.OK, await GetStatusAsync(client, "/health/ready"));

        await server.PauseAsync();
        var watch = Stopwatch.StartNew();
        var whilePaused = await GetStatusAsync(client, "/health/ready");
        var elapsed = watch.Elapsed;
        await server.UnpauseAsync();

        Assert.Equal(HttpStatusCode.ServiceUnavailable, whilePaused);
        Assert.InRange(elapsed, TimeSpan.Zero, TimeSpan.FromSeconds(5));
        Assert.Equal(HttpStatusCode.OK, await GetStatusAsync(client, "/health/ready"));
    }

    private static async Task<HttpStatusCode> GetStatusAsync(HttpClient client, string path)
    {
        using var response = await client.GetAsync(path, TestContext.Current.CancellationToken);
        return response.StatusCode;
    }
}
