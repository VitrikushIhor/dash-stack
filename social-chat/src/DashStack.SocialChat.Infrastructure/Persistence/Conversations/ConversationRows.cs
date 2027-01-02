using DashStack.SocialChat.Domain.Conversations;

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

    /// <summary>The <c>seq</c> of the newest message. 0 while there are no messages.</summary>
    public long LastSeq { get; init; }

    /// <summary>Null while there are no messages.</summary>
    public DateTimeOffset? LastMessageAt { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }

    public List<ConversationMemberRow> Members { get; init; } = [];

    public List<MessageRow> Messages { get; init; } = [];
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

    /// <summary>The member has read the messages up to it. It only grows and is never greater than the last <c>seq</c>.</summary>
    public long LastReadSeq { get; init; }

    /// <summary>The member of a group with the earliest time becomes the owner when the owner leaves.</summary>
    public required DateTimeOffset JoinedAt { get; init; }
}

internal sealed class MessageRow
{
    public required Guid Id { get; init; }

    public Guid ConversationId { get; init; }

    public required long Seq { get; init; }

    public required MessageKind Kind { get; init; }

    /// <summary>Always there, except in a SYSTEM message without an event. It stays after the account is deleted.</summary>
    public string? SenderId { get; init; }

    /// <summary>From the app of the sender, so sending twice makes one message. Null for the introduction of a request.</summary>
    public Guid? ClientMessageId { get; init; }

    /// <summary>
    /// Null for TEXT means that it was erased with the account of the sender. For RENAMED the new name of the group: the sender
    /// wrote it too, so it is erased by the same rule.
    /// </summary>
    public string? Body { get; init; }

    /// <summary>What a SYSTEM message says. <see cref="SenderId"/> did it.</summary>
    public SystemEvent? Event { get; init; }

    /// <summary>The other person of the event. It stays after the account is deleted, like <see cref="SenderId"/>.</summary>
    public string? SubjectId { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }
}
