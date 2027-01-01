using System.Collections.Concurrent;
using System.Text.Json;
using DashStack.SocialChat.Api.Hubs;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class HubSignInTests(CoreApi coreApi) : IClassFixture<CoreApi>
{
    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Theory]
    [InlineData(null)]
    [InlineData("SENIOR_MODERATOR")]
    public async Task Ping_answers_with_the_person_from_the_token(string? platformRole)
    {
        await using var api = new SocialChatApi(coreApi);
        await using var connection = api.CreateHubConnection(coreApi.Key.Sign(new() { PlatformRole = platformRole }));
        await connection.StartAsync(Cancellation);

        var reply = await connection.InvokeAsync<JsonElement>("Ping", "hello", Cancellation);

        Assert.Equal("hello", reply.GetProperty("text").GetString());
        Assert.Equal("cm5user0000", reply.GetProperty("userId").GetString());
        Assert.Equal(platformRole, reply.GetProperty("platformRole").GetString());
    }

    [Theory]
    [InlineData(null)]
    [InlineData("null")]
    [InlineData("https://evil.example.com")]
    [InlineData("http://app.example.com")]
    [InlineData("https://app.example.com.evil.com")]
    public async Task Missing_or_foreign_origin_is_rejected(string? origin)
    {
        await using var api = new SocialChatApi(coreApi);

        await AssertRejectedAsync(api, coreApi.Key.Sign(new()), 403, origin);
    }

    [Fact]
    public async Task Token_that_core_api_did_not_issue_for_this_service_is_rejected()
    {
        await using var api = new SocialChatApi(coreApi);
        using var otherKey = new SigningKey("key-1");

        // Longer ago than the allowed clock difference, but far less than the .NET default of 5 minutes.
        await AssertRejectedAsync(api, coreApi.Key.Sign(new() { Life = TimeSpan.FromSeconds(-10) }));
        await AssertRejectedAsync(api, coreApi.Key.Sign(new() { Audience = "dash-stack-api" }));
        await AssertRejectedAsync(api, coreApi.Key.Sign(new() { Issuer = "someone-else" }));
        await AssertRejectedAsync(api, coreApi.Key.Sign(new() { UserId = null }));
        await AssertRejectedAsync(api, coreApi.Key.Sign(new() { SessionId = null }));
        await AssertRejectedAsync(api, coreApi.Key.SignWithHs256(new()));
        await AssertRejectedAsync(api, coreApi.Key.SignWithAlgorithmAlias(new()));
        await AssertRejectedAsync(api, SigningKey.LeaveUnsigned(new()));
        await AssertRejectedAsync(api, otherKey.Sign(new()));
        await AssertRejectedAsync(api, "not-a-token");
        await AssertRejectedAsync(api, string.Empty);
    }

    [Fact]
    public async Task Connection_closes_when_the_token_expires()
    {
        await using var api = new SocialChatApi(coreApi);
        var life = TimeSpan.FromSeconds(5);
        var expiresAt = DateTime.UtcNow + life;
        await using var connection = api.CreateHubConnection(coreApi.Key.Sign(new() { Life = life }));
        var closed = new TaskCompletionSource();
        connection.Closed += _ =>
        {
            closed.SetResult();
            return Task.CompletedTask;
        };
        await connection.StartAsync(Cancellation);
        await connection.InvokeAsync<JsonElement>("Ping", "still valid", Cancellation);

        await closed.Task.WaitAsync(TimeSpan.FromSeconds(20), Cancellation);

        // The time in a token is in whole seconds, so it can expire up to a second earlier.
        Assert.InRange(DateTime.UtcNow, expiresAt.AddSeconds(-1), expiresAt.AddSeconds(10));
    }

    [Fact]
    public async Task Every_connection_of_a_person_gets_an_event_for_that_person()
    {
        await using var api = new SocialChatApi(coreApi);
        await using var first = api.CreateHubConnection(coreApi.Key.Sign(new()));
        await using var second = api.CreateHubConnection(coreApi.Key.Sign(new()));
        await using var stranger = api.CreateHubConnection(coreApi.Key.Sign(new() { UserId = "cm5user1111" }));
        var received = new ConcurrentQueue<string>();
        first.On("Event", () => received.Enqueue("first"));
        second.On("Event", () => received.Enqueue("second"));
        stranger.On("Event", () => received.Enqueue("stranger"));
        HubConnection[] connections = [first, second, stranger];
        var ends = connections.Select(connection =>
        {
            var end = new TaskCompletionSource();
            connection.On("End", end.SetResult);
            return end.Task;
        }).ToArray();
        await Task.WhenAll(connections.Select(connection => connection.StartAsync(Cancellation)));
        await Task.WhenAll(connections.Select(connection => connection.InvokeAsync<JsonElement>("Ping", "registered", Cancellation)));

        await api.Services.GetRequiredService<IHubContext<ChatHub>>().Clients.User("cm5user0000").SendAsync("Event", Cancellation);

        await api.Services.GetRequiredService<IHubContext<ChatHub>>().Clients.All.SendAsync("End", Cancellation);
        await Task.WhenAll(ends).WaitAsync(TimeSpan.FromSeconds(10), Cancellation);
        Assert.Equal(["first", "second"], received.Order());
    }

    private static async Task AssertRejectedAsync(
        SocialChatApi api,
        string token,
        int expectedStatus = 401,
        string? origin = SocialChatApi.AllowedOrigin)
    {
        await using var connection = api.CreateHubConnection(token, origin);

        var error = await Assert.ThrowsAnyAsync<Exception>(() => connection.StartAsync(Cancellation));

        Assert.Contains($"'{expectedStatus}'", error.ToString(), StringComparison.Ordinal);
    }
}
