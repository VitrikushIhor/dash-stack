using DashStack.SocialChat.Api.Authentication;
using Microsoft.AspNetCore.SignalR;

namespace DashStack.SocialChat.Api.Hubs;

/// <summary>Lets <c>Clients.User(id)</c> reach every connection of a person by the user ID of core-api.</summary>
internal sealed class TokenUserIdProvider : IUserIdProvider
{
    public string? GetUserId(HubConnectionContext connection) => connection.User.FindCurrentUser()?.Id;
}
