namespace DashStack.SocialChat.Application.Conversations;

/// <summary>A member has read the chat up to a message.</summary>
/// <param name="ConversationId">The chat.</param>
/// <param name="UserId">Who has read it.</param>
/// <param name="Seq">The last message that is read.</param>
public sealed record ReadUpdate(Guid ConversationId, string UserId, long Seq);
