using System.Net;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.SignalR.Client;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>
/// Anna asks two people. One says nothing, the other declines. Every route must give Anna the same answer about both, at
/// every moment.
/// </summary>
public sealed class SilentDeclineTests(PostgresServer server, CoreApi coreApi)
    : RequestTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    private const string Silent = "silent";
    private const string Declines = "declines";

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Sender_gets_the_same_answers_for_a_decline_and_for_silence(bool isDiscoverable)
    {
        var requests = await AskBothAsync(isDiscoverable);

        // Before the end, after the end, after the wait.
        foreach (var (days, open, sendingAgain) in new[] { (0, 2, "ALREADY_PENDING"), (13, 2, "ALREADY_PENDING"), (1, 0, "NOT_ALLOWED"), (15, 0, "NOT_ALLOWED") })
        {
            await PassAsync(TimeSpan.FromDays(days));
            var silent = await ReadEverythingAsync(Silent, requests[Silent]);
            var declined = await ReadEverythingAsync(Declines, requests[Declines]);

            Assert.Equal(silent, declined);
            Assert.Equal(open, (int)(await ListAsync("anna", "outgoing")).Body!["totalCount"]!);
            Assert.Contains(silent, answer => answer.Contains(sendingAgain, StringComparison.Ordinal));
            await AssertNextRequestAsync(Silent, hasTime: open == 0);
            await AssertNextRequestAsync(Declines, hasTime: open == 0);
        }

        await PassAsync(TimeSpan.FromDays(1));
        if (isDiscoverable)
        {
            await AssertNextRequestAsync(Silent, hasTime: false);
            await AssertNextRequestAsync(Declines, hasTime: false);
        }

        var expected = isDiscoverable ? HttpStatusCode.Created : HttpStatusCode.NotFound;
        Assert.Equal((expected, expected), ((await SendAsync("anna", Silent)).Status, (await SendAsync("anna", Declines)).Status));
    }

    [Theory]
    [InlineData(0, HttpStatusCode.NoContent)]
    [InlineData(14, HttpStatusCode.Conflict)]
    public async Task Cancelling_gives_the_same_answer_and_the_same_wait(int days, HttpStatusCode expected)
    {
        var requests = await AskBothAsync(isDiscoverable: true);
        await PassAsync(TimeSpan.FromDays(days));

        foreach (var attempt in new[] { 1, 2 })
        {
            var silent = await CancelAsync("anna", requests[Silent]);
            var declined = await CancelAsync("anna", requests[Declines]);
            Assert.True(silent.Status == expected, $"Attempt {attempt}: {silent}");
            Assert.Equal(silent.ToString(), declined.ToString());
        }

        Assert.Equal(
            await ReadEverythingAsync(Silent, requests[Silent]),
            await ReadEverythingAsync(Declines, requests[Declines]));
        AssertFails(await SendAsync("anna", Declines), HttpStatusCode.Forbidden, "NOT_ALLOWED");
        await AssertNextRequestAsync(Silent, hasTime: true);
        await AssertNextRequestAsync(Declines, hasTime: true);
    }

    [Fact]
    public async Task Sender_gets_no_event_about_a_decline()
    {
        await SavePeopleAsync("anna", Silent, Declines);
        await using var connection = Api.CreateHubConnection(CoreApi.Key.Sign(new() { UserId = "anna" }));
        var events = new System.Collections.Concurrent.ConcurrentQueue<string>();
        foreach (var name in new[] { "RequestReceived", "RequestAccepted" })
        {
            connection.On<JsonNode>(name, request => events.Enqueue($"{name} {request["id"]}"));
        }

        await connection.StartAsync(TestContext.Current.CancellationToken);
        await DeclineAsync(Declines, await RequestAsync("anna", Declines));
        var accepted = await RequestAsync("anna", Silent);
        await AcceptAsync(Silent, accepted);

        // Events arrive in order, so the decline would be first.
        await Eventually.IsTrueAsync(() => Task.FromResult(!events.IsEmpty));
        Assert.Equal([$"RequestAccepted {accepted}"], events);
    }

    [Fact]
    public async Task Person_who_declined_can_ask_and_the_old_request_still_looks_open()
    {
        await SavePeopleAsync("anna", "ben");
        var first = await RequestAsync("anna", "ben");
        await DeclineAsync("ben", first);

        var second = await RequestAsync("ben", "anna");

        Assert.Equal([first], (await ListAsync("anna", "outgoing")).Ids);
        Assert.Equal([second], (await ListAsync("anna", "incoming")).Ids);
        Assert.Equal(second, (string?)(await PartnerAsync("anna", "ben")).Body!["request"]!["id"]);
        AssertFails(await SendAsync("anna", "ben"), HttpStatusCode.Conflict, "ALREADY_PENDING", box: "INCOMING");

        Assert.Equal(HttpStatusCode.OK, (await AcceptAsync("anna", second)).Status);
        Assert.Empty((await ListAsync("anna", "outgoing")).Ids);
        Assert.Equal(0, (int)(await ListAsync("anna", "outgoing")).Body!["totalCount"]!);
        Assert.Null((await PartnerAsync("anna", "ben")).Body!["request"]);
        Assert.Equal(1, await CountAsync("conversations"));
    }

    [Fact]
    public async Task Recipient_does_not_see_a_declined_request_any_more()
    {
        var requests = await AskBothAsync(isDiscoverable: true);

        Assert.Empty((await ListAsync(Declines, "incoming")).Ids);
        Assert.Null((await PartnerAsync(Declines, "anna")).Body!["request"]);
        Assert.Equal(0, (int)(await CallAsync(Declines, HttpMethod.Get, "/v1/me/counters")).Body!["openRequests"]!);
        Assert.Equal(HttpStatusCode.NoContent, (await DeclineAsync(Declines, requests[Declines])).Status);
        AssertFails(await AcceptAsync(Declines, requests[Declines]), HttpStatusCode.Conflict, "NO_LONGER_ACTIVE", state: "DECLINED");
    }

    private async Task<Dictionary<string, string>> AskBothAsync(bool isDiscoverable)
    {
        await SavePeopleAsync("anna", Silent, Declines);
        var requests = new Dictionary<string, string>
        {
            [Silent] = await RequestAsync("anna", Silent),
            [Declines] = await RequestAsync("anna", Declines),
        };
        // The same moment for both, so the times can be compared too.
        await ExecuteAsync("UPDATE chat_requests SET created_at = now(), expires_at = now() + interval '336 hours'");
        Assert.Equal(HttpStatusCode.NoContent, (await DeclineAsync(Declines, requests[Declines])).Status);
        await SaveAsync(Silent, isDiscoverable);
        await SaveAsync(Declines, isDiscoverable);
        return requests;
    }

    /// <summary>The time is in the profile and in the search, and it is 30 days after Anna sent her request.</summary>
    private async Task AssertNextRequestAsync(string person, bool hasTime)
    {
        var expected = hasTime
            ? (DateTime?)await ExecuteAsync($"SELECT created_at + interval '720 hours' FROM chat_requests WHERE sender_id = 'anna' AND recipient_id = '{person}'")
            : null;
        var profile = (await PartnerAsync("anna", person)).Body!;
        var found = (await CallAsync("anna", HttpMethod.Get, "/v1/partners?language=en")).Body!["items"]!.AsArray()
            .SingleOrDefault(item => (string?)item!["profile"]!["userId"] == person);

        Assert.Equal(expected, ((DateTimeOffset?)profile["nextRequestAt"])?.UtcDateTime);
        if (found is not null)
        {
            Assert.Equal(expected, ((DateTimeOffset?)found["nextRequestAt"])?.UtcDateTime);
        }
    }

    /// <summary>Every answer that Anna can get about a person, without the ID of the person and of the request.</summary>
    private async Task<List<string>> ReadEverythingAsync(string person, string requestId)
    {
        var search = await CallAsync("anna", HttpMethod.Get, "/v1/partners?language=en");
        var list = await ListAsync("anna", "outgoing");
        string[] answers =
        [
            Find(search, item => item["profile"]!["userId"]),
            Find(list, item => item["partner"]!["userId"]),
            (await PartnerAsync("anna", person)).ToString(),
            (await SendAsync("anna", person)).ToString(),
            (await AcceptAsync("anna", requestId)).ToString(),
            (await DeclineAsync("anna", requestId)).ToString(),
            (await ListAsync("anna", "incoming")).ToString(),
            (await CallAsync("anna", HttpMethod.Get, "/v1/me/counters")).ToString(),
        ];
        return [.. answers.Select(answer => answer.Replace(person, "person", StringComparison.Ordinal).Replace(requestId, "request", StringComparison.Ordinal))];

        string Find(Answer answer, Func<JsonNode, JsonNode?> userId) =>
            answer.Body!["items"]!.AsArray().SingleOrDefault(item => (string?)userId(item!) == person)?.ToJsonString() ?? "not in the list";
    }
}
