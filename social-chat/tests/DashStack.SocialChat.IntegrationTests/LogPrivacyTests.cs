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
        await using var api = new SocialChatApi(server);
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
        await WaitForRequestLogsAsync(api, count: 2);
        var records = api.Logs.GetSnapshot();
        Assert.Contains(records, record => record.Level == LogLevel.Trace && IsFrom(record, "Microsoft.AspNetCore.Http.Connections"));
        Assert.Contains(records, record => record.Level == LogLevel.Debug && IsFrom(record, "Microsoft.AspNetCore.SignalR"));
        Assert.All([Secret, token, expiredToken], secret =>
            Assert.DoesNotContain(records, record => Describe(record).Contains(secret, StringComparison.Ordinal)));
    }

    [Fact]
    public async Task Database_logs_have_no_values_at_the_most_detailed_level()
    {
        await using var api = new SocialChatApi(server);
        await using var scope = api.Services.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<SocialChatDbContext>().Database;

        await database.ExecuteSqlAsync($"SELECT {Secret}", TestContext.Current.CancellationToken);

        var records = api.Logs.GetSnapshot();
        Assert.Contains(records, record => record.Message.Contains("Executed DbCommand", StringComparison.Ordinal));
        Assert.DoesNotContain(records, record => Describe(record).Contains(Secret, StringComparison.Ordinal));
    }

    private static async Task AssertFailsAsync(HubConnection connection, string method, params object[] arguments) =>
        await Assert.ThrowsAsync<HubException>(() => connection.InvokeCoreAsync<object>(method, arguments, TestContext.Current.CancellationToken));

    private static async Task WaitForRequestLogsAsync(SocialChatApi api, int count)
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        while (api.Logs.GetSnapshot().Count(record => IsFrom(record, "Microsoft.AspNetCore.HttpLogging")) < count)
        {
            await Task.Delay(TimeSpan.FromMilliseconds(50), timeout.Token);
        }
    }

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
