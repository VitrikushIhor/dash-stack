namespace DashStack.SocialChat.Domain.Conversations;

/// <summary>What a member wrote.</summary>
/// <param name="Id">ID of the message.</param>
/// <param name="Seq">Place in its conversation, from 1 and without gaps.</param>
/// <param name="SenderId">The member.</param>
/// <param name="Body">Plain text without spaces around it.</param>
/// <param name="CreatedAt">When it was saved.</param>
public sealed record TextMessage(Guid Id, long Seq, string SenderId, string Body, DateTimeOffset CreatedAt)
{
    public const int MaxLength = 2000;

    /// <summary>The ID from the app of the sender. Null for the introduction of a request.</summary>
    public Guid? ClientMessageId { get; init; }
}
