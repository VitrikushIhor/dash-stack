using System.Net;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class HealthTests(PostgresServer server) : IClassFixture<PostgresServer>
{
    [Fact]
    public async Task Ready_follows_the_database_and_live_does_not()
    {
        await using var api = new SocialChatApi(server.ServiceConnectionString);
        using var client = api.CreateClient();

        Assert.Equal(HttpStatusCode.OK, await GetStatusAsync(client, "/health/live"));
        Assert.Equal(HttpStatusCode.OK, await GetStatusAsync(client, "/health/ready"));

        await server.StopAsync();

        Assert.Equal(HttpStatusCode.OK, await GetStatusAsync(client, "/health/live"));
        Assert.Equal(HttpStatusCode.ServiceUnavailable, await GetStatusAsync(client, "/health/ready"));
    }

    private static async Task<HttpStatusCode> GetStatusAsync(HttpClient client, string path)
    {
        using var response = await client.GetAsync(path, TestContext.Current.CancellationToken);
        return response.StatusCode;
    }
}
