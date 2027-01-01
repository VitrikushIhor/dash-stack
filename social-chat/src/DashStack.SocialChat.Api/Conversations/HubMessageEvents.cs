using DashStack.SocialChat.Api.Hubs;
using DashStack.SocialChat.Application.Conversations;
using Microsoft.AspNetCore.SignalR;

namespace DashStack.SocialChat.Api.Conversations;

internal sealed partial class HubMessageEvents(IHubContext<ChatHub> hub, ILogger<HubMessageEvents> logger) : IMessageEvents
{
    // Nobody waits for the task: a tab that reads nothing would hold every sender of the chat. It handles its own errors.
    public void MessageCreated(IReadOnlyList<string> memberIds, MessageView message) => _ = SendAsync(memberIds, message);

    private async Task SendAsync(IReadOnlyList<string> memberIds, MessageView message)
    {
        try
        {
            await hub.Clients.Users(memberIds).SendAsync("MessageCreated", message);
        }
#pragma warning disable CA1031 // The message is already saved, so no error of the broadcast may reach the sender.
        catch (Exception error)
#pragma warning restore CA1031
        {
            LogNotSent(message.Id, message.ConversationId, error.GetType().Name);
        }
    }

    // Only the type: the text of an error can have a part of the message.
    [LoggerMessage(Level = LogLevel.Warning, Message = "MessageCreated of message {MessageId} in chat {ConversationId} was not sent: {Error}")]
    private partial void LogNotSent(Guid messageId, Guid conversationId, string error);
}
