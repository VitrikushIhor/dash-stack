using DashStack.SocialChat.Api.Authentication;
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
}

internal sealed record PingReply(string Text, string UserId, PlatformRole? PlatformRole);
