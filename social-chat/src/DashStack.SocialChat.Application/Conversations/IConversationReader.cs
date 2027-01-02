using DashStack.SocialChat.Domain.Conversations;

namespace DashStack.SocialChat.Application.Conversations;

/// <summary>Chats and messages as one of the members sees them. A member never gets a message from before they joined.</summary>
public interface IConversationReader
{
    /// <summary>From this number on, a chat only says that there are many unread messages. So nobody reads a whole chat.</summary>
    public const int MaxUnreadCount = 100;

    /// <summary>My next chats after a position, in the order of <see cref="ConversationPosition"/>.</summary>
    Task<IReadOnlyList<StoredConversation>> ListAsync(ConversationSearch search, CancellationToken cancellationToken);

    /// <summary>Null when it does not exist, and also when I am not a member.</summary>
    Task<StoredConversation?> FindAsync(string userId, Guid conversationId, CancellationToken cancellationToken);

    /// <summary>The sum of <see cref="StoredConversation.UnreadCount"/> of all my chats.</summary>
    Task<int> CountUnreadAsync(string userId, CancellationToken cancellationToken);

    /// <summary>Null when I am not a member or the chat does not exist.</summary>
    Task<Membership?> FindMembershipAsync(string userId, Guid conversationId, CancellationToken cancellationToken);

    /// <summary>The part of the range that is next to its start or its end, always the oldest message first.</summary>
    Task<IReadOnlyList<MessageView>> ListMessagesAsync(MessageSearch search, CancellationToken cancellationToken);
}

/// <summary>I see only messages after JoinedSeq.</summary>
public sealed record Membership(ConversationKind Kind, long JoinedSeq);

/// <summary>Kind is null for every chat. After is the last chat of the page before, or null for the first page.</summary>
public sealed record ConversationSearch(string UserId, ConversationKind? Kind, ConversationPosition? After, int Limit);

/// <summary>A place in the list: later first, then the greater ID.</summary>
public sealed record ConversationPosition(DateTimeOffset UpdatedAt, Guid Id);

/// <summary>
/// PartnerId is the other person of a one to one chat, also when they have no profile any more. UnreadCount is at most
/// <see cref="IConversationReader.MaxUnreadCount"/>. Role is mine. MemberCount is 0 for a one to one chat.
/// </summary>
public sealed record StoredConversation(
    Guid Id,
    ConversationKind Kind,
    string? Title,
    string? PartnerId,
    MessageView? LastMessage,
    DateTimeOffset UpdatedAt,
    int UnreadCount,
    long LastReadSeq,
    long? PartnerLastReadSeq,
    int MemberCount,
    MemberRole Role);

/// <summary>Messages between two places, without both of them.</summary>
/// <param name="ConversationId">The chat.</param>
/// <param name="AfterSeq">The range starts after it.</param>
/// <param name="BeforeSeq">The range ends before it. Null when it has no end.</param>
/// <param name="Side">Which messages to take when there are more than the limit.</param>
/// <param name="Limit">How many messages to take.</param>
public sealed record MessageSearch(Guid ConversationId, long AfterSeq, long? BeforeSeq, RangeSide Side, int Limit);

public enum RangeSide
{
    Oldest,
    Newest,
}
