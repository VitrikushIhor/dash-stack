using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Application.Requests;
using DashStack.SocialChat.Domain.Profiles;
using DashStack.SocialChat.Domain.Requests;
using DashStack.SocialChat.Infrastructure;
using Microsoft.Extensions.DependencyInjection;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>Starts the service and has the steps that tests about chat requests share.</summary>
public abstract class RequestTestBase(PostgresServer server, CoreApi coreApi) : IAsyncLifetime
{
    protected const string Path = "/v1/requests";
    protected const string Intro = "Shall we practise together?";

    private protected SocialChatApi Api { get; private set; } = null!;

    private protected CoreApi CoreApi => coreApi;

    private protected PostgresServer Server => server;

    /// <summary>Settings of the service that a class of tests needs instead of the default ones.</summary>
    private protected virtual Dictionary<string, string>? Settings => null;

    public async ValueTask InitializeAsync()
    {
        Api = new SocialChatApi(coreApi, server, Settings);
        await Api.Services.MigrateDatabaseAsync(TestContext.Current.CancellationToken);
        using var client = Api.CreateClient();
        await Eventually.IsTrueAsync(async () =>
        {
            using var response = await client.GetAsync("/health/ready", TestContext.Current.CancellationToken);
            return response.IsSuccessStatusCode;
        });
        await ExecuteAsync("DELETE FROM profiles; DELETE FROM conversations; DELETE FROM group_actions");
    }

    public async ValueTask DisposeAsync()
    {
        await Api.DisposeAsync();
        GC.SuppressFinalize(this);
    }

    protected async Task SavePeopleAsync(params string[] userIds)
    {
        foreach (var userId in userIds)
        {
            await SaveAsync(userId);
        }
    }

    protected async Task SaveAsync(string userId, bool isDiscoverable = true)
    {
        var profile = Profile.Create(userId, new ProfileDraft
        {
            DisplayName = $"Name of {userId}",
            NativeLanguages = ["en"],
            LearningLanguage = "uk",
            LearningLevel = "A1",
            IsDiscoverable = isDiscoverable,
            ShowsPresence = true,
        });
        await using var scope = Api.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<IProfileRepository>()
            .SaveAsync(profile.Value!, DateTimeOffset.UtcNow, TestContext.Current.CancellationToken);
    }

    protected Task<Answer> SendAsync(string from, string to, string intro = Intro) =>
        CallAsync(from, HttpMethod.Post, Path, new JsonObject { ["recipientId"] = to, ["intro"] = intro });

    /// <summary>Sends a request that must work and returns its ID.</summary>
    protected async Task<string> RequestAsync(string from, string to)
    {
        var answer = await SendAsync(from, to);
        Assert.True(answer.Status == HttpStatusCode.Created, answer.ToString());
        return answer.Text("id")!;
    }

    /// <summary>Saves a request without the service, so the limits do not count the call.</summary>
    protected async Task<string> StoreAsync(string from, string to)
    {
        var request = ChatRequest.Create(from, new ChatRequestDraft { RecipientId = to, Intro = Intro }, DateTimeOffset.UtcNow).Value!;
        await using var scope = Api.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<IRequestRepository>().AddAsync(request, TestContext.Current.CancellationToken);
        return request.Id.ToString();
    }

    protected Task<Answer> AcceptAsync(string userId, string id) => CallAsync(userId, HttpMethod.Post, $"{Path}/{id}/accept");

    protected Task<Answer> DeclineAsync(string userId, string id) => CallAsync(userId, HttpMethod.Post, $"{Path}/{id}/decline");

    protected Task<Answer> CancelAsync(string userId, string id) => CallAsync(userId, HttpMethod.Post, $"{Path}/{id}/cancel");

    protected Task<Answer> ListAsync(string userId, string box) => CallAsync(userId, HttpMethod.Get, $"{Path}?box={box}");

    protected Task<Answer> PartnerAsync(string userId, string partnerId) => CallAsync(userId, HttpMethod.Get, $"/v1/partners/{partnerId}");

    protected Task<Answer> CallAsync(string userId, HttpMethod method, string address, JsonNode? body = null) =>
        CallAsync(Api, userId, method, address, body);

    private protected async Task<Answer> CallAsync(SocialChatApi api, string userId, HttpMethod method, string address, JsonNode? body = null)
    {
        using var client = api.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", coreApi.Key.Sign(new() { UserId = userId }));
        using var message = new HttpRequestMessage(method, address) { Content = body is null ? null : JsonContent.Create(body) };
        using var response = await client.SendAsync(message, TestContext.Current.CancellationToken);
        var json = response.StatusCode == HttpStatusCode.NoContent
            ? null
            : await response.Content.ReadFromJsonAsync<JsonNode>(TestContext.Current.CancellationToken);
        (json as JsonObject)?.Remove("traceId");
        return new Answer(response.StatusCode, json);
    }

    /// <summary>Lets time pass for every request.</summary>
    protected Task PassAsync(TimeSpan time) => ExecuteAsync(
        FormattableString.Invariant($"UPDATE chat_requests SET created_at = created_at - interval '{time.TotalSeconds} seconds', expires_at = expires_at - interval '{time.TotalSeconds} seconds'"));

    protected Task<object?> ExecuteAsync(string sql) => PostgresServer.ExecuteAsync(server.ServiceConnectionString, sql);

    protected async Task<long> CountAsync(string from) => (long)(await ExecuteAsync($"SELECT count(*) FROM {from}"))!;

    protected int CountQueries() =>
        Api.Logs.GetSnapshot().Count(record => record.Message.StartsWith("Executed DbCommand", StringComparison.Ordinal));

    protected static IEnumerable<string> Errors(Answer answer) =>
        answer.Body!["errors"]!.AsArray().Select(error => $"{error!["field"]}:{error["reason"]}");

    protected static void AssertFails(Answer answer, HttpStatusCode status, string code, string? state = null, string? box = null)
    {
        Assert.True(answer.Status == status, answer.ToString());
        Assert.Equal((code, state, box), (answer.Text("code"), answer.Text("state"), answer.Text("box")));
    }

    protected sealed record Answer(HttpStatusCode Status, JsonNode? Body)
    {
        public string? Text(string name) => (string?)Body?[name];

        public List<string> Ids => [.. Body!["items"]!.AsArray().Select(item => (string)item!["id"]!)];

        public override string ToString() => $"{(int)Status} {Body?.ToJsonString()}";
    }
}
