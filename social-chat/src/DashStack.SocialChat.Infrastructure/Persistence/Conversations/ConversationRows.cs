namespace DashStack.SocialChat.Infrastructure.Persistence.Conversations;

internal sealed class ConversationRow
{
    public required Guid Id { get; init; }

    public required ConversationKind Kind { get; init; }

    /// <summary>Only for GROUP.</summary>
    public string? Title { get; init; }

    /// <summary>The two people of a DIRECT chat, the smaller ID first. They also stay after an account is deleted.</summary>
    public string? UserLowId { get; init; }

    public string? UserHighId { get; init; }

    public long LastSeq { get; init; }

    /// <summary>Null while there are no messages.</summary>
    public DateTimeOffset? LastMessageAt { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }

    public List<ConversationMemberRow> Members { get; init; } = [];
}

internal sealed class ConversationMemberRow
{
    public Guid ConversationId { get; init; }

    public required string UserId { get; init; }

    /// <summary>A copy of the kind of the conversation, so a constraint can keep an OWNER out of a DIRECT chat.</summary>
    public required ConversationKind Kind { get; init; }

    public required MemberRole Role { get; init; }

    /// <summary>The member sees only messages after it.</summary>
    public long JoinedSeq { get; init; }

    public long LastReadSeq { get; init; }
}

internal enum ConversationKind
{
    Direct,
    Group,
}

internal enum MemberRole
{
    Owner,
    Member,
}
