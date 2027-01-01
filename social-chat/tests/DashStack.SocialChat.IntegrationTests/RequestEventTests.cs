using System.Collections.Concurrent;
using System.Net;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.SignalR.Client;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class RequestEventTests(PostgresServer server, CoreApi coreApi)
    : RequestTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    [Fact]
    public async Task Every_tab_of_the_right_person_gets_the_event_with_the_same_data_as_the_list()
    {
        await SavePeopleAsync("anna", "ben", "carl");
        var received = new ConcurrentQueue<(string Tab, string Event, JsonNode Data)>();
        await using var anna = await OpenTabAsync("anna", "anna", received);
        await using var ben1 = await OpenTabAsync("ben-1", "ben", received);
        await using var ben2 = await OpenTabAsync("ben-2", "ben", received);
        await using var carl = await OpenTabAsync("carl", "carl", received);

        var sent = await SendAsync("anna", "ben");
        await Eventually.IsTrueAsync(() => Task.FromResult(received.Count >= 2));

        Assert.Equal(["ben-1 RequestReceived", "ben-2 RequestReceived"], received.Select(item => $"{item.Tab} {item.Event}").Order(StringComparer.Ordinal));
        var listed = Assert.Single((await ListAsync("ben", "incoming")).Body!["items"]!.AsArray());
        Assert.All(received, item => Assert.True(JsonNode.DeepEquals(listed, item.Data), item.Data.ToJsonString()));

        received.Clear();
        var accepted = await AcceptAsync("ben", sent.Text("id")!);
        await AcceptAsync("ben", sent.Text("id")!);
        // Arrives after the events above, if there were more of them.
        await RequestAsync("carl", "anna");
        await Eventually.IsTrueAsync(() => Task.FromResult(received.Any(item => item.Event == "RequestReceived")));

        Assert.Equal(["anna RequestAccepted", "anna RequestReceived"], received.Select(item => $"{item.Tab} {item.Event}"));
        var expected = sent.Body!.DeepClone();
        expected["conversationId"] = accepted.Text("conversationId");
        Assert.True(received.TryPeek(out var first));
        Assert.True(JsonNode.DeepEquals(expected, first.Data), first.Data.ToJsonString());
    }

    [Fact]
    public async Task Person_without_an_open_tab_finds_the_request_in_the_list()
    {
        await SavePeopleAsync("anna", "ben");

        var sent = await SendAsync("anna", "ben");

        Assert.Equal(HttpStatusCode.Created, sent.Status);
        Assert.Equal([sent.Text("id")!], (await ListAsync("ben", "incoming")).Ids);
    }

    private async Task<HubConnection> OpenTabAsync(string tab, string userId, ConcurrentQueue<(string Tab, string Event, JsonNode Data)> received)
    {
        var connection = Api.CreateHubConnection(CoreApi.Key.Sign(new() { UserId = userId }));
        foreach (var name in new[] { "RequestReceived", "RequestAccepted" })
        {
            connection.On<JsonNode>(name, data => received.Enqueue((tab, name, data)));
        }

        await connection.StartAsync(TestContext.Current.CancellationToken);
        // Answers only after the connection is registered for its person.
        await connection.InvokeAsync<JsonNode>("Ping", "registered", TestContext.Current.CancellationToken);
        return connection;
    }
}
