namespace DashStack.SocialChat.Application.Conversations;

public interface IReadMarkRepository
{
    /// <summary>
    /// Moves the mark of a member forward, but not past the last message. Parallel calls never move it back, and it does
    /// not wait for people who send. Null when the chat does not exist or this person is not a member.
    /// </summary>
    Task<ReadMark?> MoveAsync(Guid conversationId, string userId, long seq, CancellationToken cancellationToken);
}

/// <summary>Until where a member has read a chat.</summary>
/// <param name="Seq">The last message that is read, or 0.</param>
/// <param name="HasMoved">False when the mark was already there or further.</param>
/// <param name="PartnerId">The other member of a DIRECT chat. Only when the mark has moved.</param>
public sealed record ReadMark(long Seq, bool HasMoved, string? PartnerId);
