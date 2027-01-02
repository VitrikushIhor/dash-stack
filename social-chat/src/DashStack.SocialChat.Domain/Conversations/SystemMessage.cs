namespace DashStack.SocialChat.Domain.Conversations;

/// <summary>
/// Says what happened in a group. It has IDs and no names of people, because an account can be deleted. It has no ID from an app
/// and never counts as unread.
/// </summary>
/// <param name="Id">ID of the message.</param>
/// <param name="Seq">Place in the group. System messages and texts share the numbers.</param>
/// <param name="Event">What happened.</param>
/// <param name="ActorId">Who did it: who created, joined, left, renamed or removed. For a new owner, the old one who left.</param>
/// <param name="CreatedAt">When it was saved.</param>
public sealed record SystemMessage(Guid Id, long Seq, SystemEvent Event, string ActorId, DateTimeOffset CreatedAt)
{
    /// <summary>The other person it is about: who was removed, or the new owner. Null for every other event.</summary>
    public string? SubjectId { get; init; }

    /// <summary>The new name of the group, only for <see cref="SystemEvent.Renamed"/>. A person wrote it, so it is treated like a text.</summary>
    public string? Title { get; init; }
}
