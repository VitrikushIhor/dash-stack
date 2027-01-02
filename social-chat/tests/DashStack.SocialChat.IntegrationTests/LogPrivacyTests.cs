using System.Net.WebSockets;
using System.Text;
using DashStack.SocialChat.Infrastructure.Persistence;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Testing;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class LogPrivacyTests(PostgresServer server, CoreApi coreApi)
    : IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    private const string Secret = "do-not-log-me";

    [Fact]
    public async Task Request_logs_have_a_request_id_and_no_token_at_the_most_detailed_level()
    {
        await using var api = new SocialChatApi(coreApi, server);
        using var client = api.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", Secret);

        await client.GetAsync($"/hubs/chat?access_token={Secret}", TestContext.Current.CancellationToken);

        var records = api.Logs.GetSnapshot();
        var requestLog = Assert.Single(records, record => record.Category?.Contains("HttpLogging", StringComparison.Ordinal) == true);
        Assert.Contains("/hubs/chat", requestLog.Message, StringComparison.Ordinal);
        Assert.Contains("RequestId", Describe(requestLog), StringComparison.Ordinal);
        Assert.DoesNotContain(records, record => Describe(record).Contains(Secret, StringComparison.Ordinal));
    }

    [Fact]
    public async Task Hub_logs_have_no_message_text_and_no_token_at_the_most_detailed_level()
    {
        await using var api = new SocialChatApi(coreApi);
        var token = coreApi.Key.Sign(new());
        var expiredToken = coreApi.Key.Sign(new() { Life = TimeSpan.FromMinutes(-1) });
        await using (var rejected = api.CreateHubConnection(expiredToken))
        {
            await Assert.ThrowsAnyAsync<Exception>(() => rejected.StartAsync(TestContext.Current.CancellationToken));
        }

        await using (var connection = api.CreateHubConnection(token))
        {
            await connection.StartAsync(TestContext.Current.CancellationToken);
            await connection.InvokeAsync<object>("Ping", Secret, TestContext.Current.CancellationToken);
            await AssertFailsAsync(connection, "Ping", new { text = Secret });
            await AssertFailsAsync(connection, "Ping", Secret, Secret);
            await AssertFailsAsync(connection, "NoSuchMethod", Secret);
        }

        // The request log is written when the connection ends, after every other line about it.
        await Eventually.IsTrueAsync(() => Task.FromResult(
            api.Logs.GetSnapshot().Count(record => IsFrom(record, "Microsoft.AspNetCore.HttpLogging")) == 2));
        var records = api.Logs.GetSnapshot();
        Assert.Contains(records, record => record.Level == LogLevel.Trace && IsFrom(record, "Microsoft.AspNetCore.Http.Connections"));
        Assert.Contains(records, record => record.Level == LogLevel.Debug && IsFrom(record, "Microsoft.AspNetCore.SignalR"));
        Assert.All([Secret, token, expiredToken], secret =>
            Assert.DoesNotContain(records, record => Describe(record).Contains(secret, StringComparison.Ordinal)));
    }

    [Fact]
    public async Task Hub_frame_that_is_not_json_closes_the_connection_and_is_not_in_the_logs()
    {
        await using var api = new SocialChatApi(coreApi);
        using var socket = new ClientWebSocket();
        socket.Options.SetRequestHeader("Origin", SocialChatApi.AllowedOrigin);
        var address = new UriBuilder(new Uri(api.ClientOptions.BaseAddress, "/hubs/chat"))
        {
            Scheme = "ws",
            Query = $"access_token={coreApi.Key.Sign(new())}",
        };
        await socket.ConnectAsync(address.Uri, TestContext.Current.CancellationToken);

        await SendFrameAsync(socket, """{"protocol":"json","version":1}""");
        await SendFrameAsync(socket, $$"""{"type":1,"invocationId":"1","target":"SendMessage","arguments":[{"body":t{{Secret}}}]}""");
        var received = WebSocketMessageType.Text;
        while (received != WebSocketMessageType.Close)
        {
            received = (await socket.ReceiveAsync(new byte[1024], TestContext.Current.CancellationToken)).MessageType;
        }

        await socket.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, null, TestContext.Current.CancellationToken);
        await Eventually.IsTrueAsync(() => Task.FromResult(
            api.Logs.GetSnapshot().Any(record => IsFrom(record, "Microsoft.AspNetCore.HttpLogging"))));
        Assert.DoesNotContain(api.Logs.GetSnapshot(), record => Describe(record).Contains(Secret, StringComparison.Ordinal));
    }

    [Fact]
    public async Task Database_logs_have_no_values_at_the_most_detailed_level()
    {
        await using var api = new SocialChatApi(coreApi, server);
        await using var scope = api.Services.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<SocialChatDbContext>().Database;

        await database.ExecuteSqlAsync($"SELECT {Secret}", TestContext.Current.CancellationToken);

        var records = api.Logs.GetSnapshot();
        Assert.Contains(records, record => record.Message.Contains("Executed DbCommand", StringComparison.Ordinal));
        Assert.DoesNotContain(records, record => Describe(record).Contains(Secret, StringComparison.Ordinal));
    }

    // SignalR ends every frame with this character.
    private static Task SendFrameAsync(ClientWebSocket socket, string json) =>
        socket.SendAsync(Encoding.UTF8.GetBytes($"{json}\u001e"), WebSocketMessageType.Text, true, TestContext.Current.CancellationToken);

    private static async Task AssertFailsAsync(HubConnection connection, string method, params object[] arguments) =>
        await Assert.ThrowsAsync<HubException>(() => connection.InvokeCoreAsync<object>(method, arguments, TestContext.Current.CancellationToken));

    private static bool IsFrom(FakeLogRecord record, string category) =>
        record.Category?.StartsWith(category, StringComparison.Ordinal) == true;

    private static string Describe(FakeLogRecord record)
    {
        var scopes = record.Scopes
            .OfType<IEnumerable<KeyValuePair<string, object?>>>()
            .SelectMany(scope => scope);
        return $"{record.Message} {record.Exception} {string.Join(' ', record.StructuredState ?? [])} {string.Join(' ', scopes)}";
    }
}
