namespace DashStack.SocialChat.Application.Conversations;

public interface IReadMarkRepository
{
    /// <summary>
    /// One move of a mark tells an author about at most this many messages, the newest ones. Older ones get the right number
    /// with the next page of the history.
    /// </summary>
    public const int MaxCountsInEvent = 50;

    /// <summary>
    /// Moves the mark of a member forward, but not past the last message. Parallel calls never move it back, and it does
    /// not wait for people who send. Null when the chat does not exist or this person is not a member.
    /// </summary>
    Task<ReadMark?> MoveAsync(Guid conversationId, string userId, long seq, CancellationToken cancellationToken);

    /// <summary>How many members have read these messages of one author, the oldest message first.</summary>
    Task<IReadOnlyList<ReadCount>> CountReadersAsync(
        Guid conversationId,
        string authorId,
        IReadOnlyCollection<long> seqs,
        CancellationToken cancellationToken);

    /// <summary>
    /// The authors, without the reader, of the texts that a move of a mark covers in a group, with the new number of people who
    /// have read each text. Only authors who are members and see the text, and only the texts among the newest
    /// <see cref="MaxCountsInEvent"/> messages.
    /// </summary>
    Task<ILookup<string, ReadCount>> CountReadersAfterMoveAsync(
        Guid conversationId,
        string readerId,
        long previousSeq,
        long seq,
        CancellationToken cancellationToken);
}

/// <summary>Until where a member has read a chat.</summary>
/// <param name="Seq">The last message that is read, or 0.</param>
/// <param name="Move">Null when the mark was already there or further.</param>
public sealed record ReadMark(long Seq, ReadMove? Move);

/// <summary>A mark that has moved.</summary>
/// <param name="PreviousSeq">Where it was. It can be too small when another tab moved it at the same moment, never too great.</param>
/// <param name="IsGroup">The chat is a GROUP.</param>
/// <param name="PartnerId">The other member of a DIRECT chat. Null for a GROUP, and when the partner is not a member.</param>
public sealed record ReadMove(long PreviousSeq, bool IsGroup, string? PartnerId);
