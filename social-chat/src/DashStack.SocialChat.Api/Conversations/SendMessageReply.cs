using DashStack.SocialChat.Api.Hubs;
using DashStack.SocialChat.Application.Conversations;

namespace DashStack.SocialChat.Api.Conversations;

/// <summary>Either the saved message or the error; the other one is null.</summary>
internal sealed record SendMessageReply(MessageView? Message, HubError? Error);
