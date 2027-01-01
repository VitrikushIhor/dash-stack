using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Domain.Conversations;

/// <summary>A new one to one chat. Its two members are the pair.</summary>
public sealed record DirectConversation(Guid Id, UserPair Members, TextMessage FirstMessage, DateTimeOffset CreatedAt)
{
    /// <summary>The introduction of the accepted request becomes the first message, at the moment when the chat opens.</summary>
    public static DirectConversation Open(Guid id, ChatRequest accepted, DateTimeOffset now) => new(
        id,
        accepted.Pair,
        new TextMessage(Guid.CreateVersion7(now), Seq: 1, accepted.SenderId, accepted.Intro, now),
        now);
}
