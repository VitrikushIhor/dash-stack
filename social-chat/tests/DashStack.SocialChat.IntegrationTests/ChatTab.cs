using System.Collections.Concurrent;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.SignalR.Client;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>An open page of a person: a real connection that keeps every MessageCreated.</summary>
internal sealed class ChatTab : IAsyncDisposable
{
    private readonly TaskCompletionSource _closed = new(TaskCreationOptions.RunContinuationsAsynchronously);

    private ChatTab(HubConnection connection)
    {
        Connection = connection;
        connection.On<JsonNode>("MessageCreated", Received.Enqueue);
        connection.Closed += _ =>
        {
            _closed.TrySetResult();
            return Task.CompletedTask;
        };
    }

    public HubConnection Connection { get; }

    public ConcurrentQueue<JsonNode> Received { get; } = new();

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

    public static string NewId() => Guid.NewGuid().ToString();

    public ValueTask DisposeAsync() => Connection.DisposeAsync();
}
