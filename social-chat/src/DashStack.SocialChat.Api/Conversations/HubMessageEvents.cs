using DashStack.SocialChat.Api.Hubs;
using DashStack.SocialChat.Application.Conversations;
using Microsoft.AspNetCore.SignalR;

namespace DashStack.SocialChat.Api.Conversations;

internal sealed partial class HubMessageEvents(IHubContext<ChatHub> hub, ILogger<HubMessageEvents> logger) : IMessageEvents
{
    // Nobody waits for the tasks: a tab that reads nothing would hold every sender of the chat. They handle their own errors.
    public void MessageCreated(IReadOnlyList<string> memberIds, MessageView message) =>
        _ = SendAsync(memberIds, "MessageCreated", message, error => LogMessageNotSent(message.Id, message.ConversationId, error));

    public void ReadUpdated(IReadOnlyList<string> userIds, ReadUpdate update) =>
        _ = SendAsync(userIds, "ReadUpdated", update, error => LogReadNotSent(update.Seq, update.ConversationId, error));

    public void ReadCountsUpdated(string authorId, ReadCountsUpdate update) =>
        _ = SendAsync([authorId], "ReadCountsUpdated", update, error => LogCountsNotSent(update.ConversationId, error));

    public void ReadCountsFailed(Guid conversationId, string errorType) => LogCountsNotSent(conversationId, errorType);

    private async Task SendAsync(IReadOnlyList<string> userIds, string name, object data, Action<string> logError)
    {
        try
        {
            await hub.Clients.Users(userIds).SendAsync(name, data);
        }
#pragma warning disable CA1031 // The change is already saved, so no error of the broadcast may reach the caller.
        catch (Exception error)
#pragma warning restore CA1031
        {
            // Only the type: the text of an error can have a part of the message.
            logError(error.GetType().Name);
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "MessageCreated of message {MessageId} in chat {ConversationId} was not sent: {Error}")]
    private partial void LogMessageNotSent(Guid messageId, Guid conversationId, string error);

    [LoggerMessage(Level = LogLevel.Warning, Message = "ReadUpdated up to message {Seq} in chat {ConversationId} was not sent: {Error}")]
    private partial void LogReadNotSent(long seq, Guid conversationId, string error);

    [LoggerMessage(Level = LogLevel.Warning, Message = "ReadCountsUpdated in chat {ConversationId} was not sent: {Error}")]
    private partial void LogCountsNotSent(Guid conversationId, string error);
}
