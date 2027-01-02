using DashStack.SocialChat.Api.Hubs;

namespace DashStack.SocialChat.Api.Conversations;

/// <summary>Either my mark after the call or the error; the other one is null.</summary>
internal sealed record MarkReadReply(long? LastReadSeq, HubError? Error);
