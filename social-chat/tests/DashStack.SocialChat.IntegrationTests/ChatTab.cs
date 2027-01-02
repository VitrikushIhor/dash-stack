using System.Collections.Concurrent;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.SignalR.Client;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>An open page of a person: a real connection that keeps every event about messages and groups.</summary>
internal sealed class ChatTab : IAsyncDisposable
{
    private readonly TaskCompletionSource _closed = new(TaskCreationOptions.RunContinuationsAsynchronously);

    private ChatTab(HubConnection connection)
    {
        Connection = connection;
        connection.On<JsonNode>("MessageCreated", Received.Enqueue);
        connection.On<JsonNode>("ReadUpdated", Reads.Enqueue);
        connection.On<JsonNode>("ReadCountsUpdated", ReadCounts.Enqueue);
        foreach (var name in new[] { "GroupInviteReceived", "GroupUpdated", "GroupMembershipChanged" })
        {
            connection.On<JsonNode>(name, data => Groups.Enqueue((name, data)));
        }

        connection.Closed += _ =>
        {
            _closed.TrySetResult();
            return Task.CompletedTask;
        };
    }

    public HubConnection Connection { get; }

    public ConcurrentQueue<JsonNode> Received { get; } = new();

    public ConcurrentQueue<JsonNode> Reads { get; } = new();

    public ConcurrentQueue<JsonNode> ReadCounts { get; } = new();

    public ConcurrentQueue<(string Name, JsonNode Data)> Groups { get; } = new();

    public Task Closed => _closed.Task;

    public static async Task<ChatTab> OpenAsync(SocialChatApi api, string token)
    {
        var tab = new ChatTab(api.CreateHubConnection(token));
        await tab.Connection.StartAsync(TestContext.Current.CancellationToken);
        // Answers only after the connection is registered for its person.
        await tab.Connection.InvokeAsync<JsonNode>("Ping", "registered", TestContext.Current.CancellationToken);
        return tab;
    }

    public Task<JsonNode> SendAsync(string? chat, string? body, string? id) =>
        InvokeAsync(new { conversationId = chat, clientMessageId = id, body });

    public Task<JsonNode> InvokeAsync(params object?[] arguments) =>
        Connection.InvokeCoreAsync<JsonNode>("SendMessage", arguments, TestContext.Current.CancellationToken);

    /// <summary>Sends a message that must work and returns it.</summary>
    public async Task<JsonNode> WriteAsync(string chat, string body, string? id = null)
    {
        var reply = await SendAsync(chat, body, id ?? NewId());
        Assert.True(reply["error"] is null && reply["message"] is not null, reply.ToJsonString());
        return reply["message"]!;
    }

    public Task<JsonNode> MarkAsync(string? chat, object? seq) =>
        Connection.InvokeAsync<JsonNode>("MarkRead", new { conversationId = chat, seq }, TestContext.Current.CancellationToken);

    /// <summary>Marks a chat as read, which must work, and returns the mark.</summary>
    public async Task<long> ReadAsync(string chat, long seq)
    {
        var reply = await MarkAsync(chat, seq);
        Assert.True(reply["error"] is null && reply["lastReadSeq"] is not null, reply.ToJsonString());
        return (long)reply["lastReadSeq"]!;
    }

    public static string NewId() => Guid.NewGuid().ToString();

    public ValueTask DisposeAsync() => Connection.DisposeAsync();
}
