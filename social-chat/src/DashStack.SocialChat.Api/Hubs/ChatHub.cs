using DashStack.SocialChat.Api.Authentication;
using DashStack.SocialChat.Api.Conversations;
using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Application.Identity;
using Microsoft.AspNetCore.SignalR;

namespace DashStack.SocialChat.Api.Hubs;

internal sealed class ChatHub : Hub
{
    /// <summary>Shows that the connection works and whom the service sees. Changes nothing.</summary>
    public PingReply Ping(string text)
    {
        var user = Context.User!.GetCurrentUser();
        return new PingReply(text, user.Id, user.PlatformRole);
    }

    /// <summary>Saves a message and sends MessageCreated to every tab of every member, also to this one.</summary>
    public async Task<SendMessageReply> SendMessage(SendMessageRequest? request, SendMessageHandler handler)
    {
        // Not Context.ConnectionAborted: a message of a person who closes the tab right after sending is still sent.
        var result = await handler.HandleAsync(
            Context.User!.GetCurrentUser(),
            (request ?? new SendMessageRequest()).ToDraft(),
            CancellationToken.None);
        return result.IsSuccess ? new SendMessageReply(result.Value, null) : new SendMessageReply(null, HubError.Create(result.Failure));
    }
}

internal sealed record PingReply(string Text, string UserId, PlatformRole? PlatformRole);
