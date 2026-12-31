using DashStack.SocialChat.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Testing;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class LogPrivacyTests(PostgresServer server) : IClassFixture<PostgresServer>
{
    private const string Secret = "do-not-log-me";

    [Fact]
    public async Task Request_logs_have_a_request_id_and_no_token_at_the_most_detailed_level()
    {
        await using var api = new SocialChatApi(server.ServiceConnectionString);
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
    public async Task Database_logs_have_no_values_at_the_most_detailed_level()
    {
        await using var api = new SocialChatApi(server.ServiceConnectionString);
        await using var scope = api.Services.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<SocialChatDbContext>().Database;

        await database.ExecuteSqlAsync($"SELECT {Secret}", TestContext.Current.CancellationToken);

        var records = api.Logs.GetSnapshot();
        Assert.Contains(records, record => record.Message.Contains("Executed DbCommand", StringComparison.Ordinal));
        Assert.DoesNotContain(records, record => Describe(record).Contains(Secret, StringComparison.Ordinal));
    }

    private static string Describe(FakeLogRecord record)
    {
        var scopes = record.Scopes
            .OfType<IEnumerable<KeyValuePair<string, object?>>>()
            .SelectMany(scope => scope);
        return $"{record.Message} {record.Exception} {string.Join(' ', record.StructuredState ?? [])} {string.Join(' ', scopes)}";
    }
}
