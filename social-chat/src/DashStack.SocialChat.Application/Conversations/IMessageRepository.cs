using DashStack.SocialChat.Domain.Conversations;

namespace DashStack.SocialChat.Application.Conversations;

public interface IMessageRepository
{
    /// <summary>
    /// Starts a transaction and waits until nobody else adds a message to this chat. Null when the chat does not exist or
    /// this person is not a member; then it waits for nobody.
    /// </summary>
    Task<IChatTransaction?> LockChatAsync(Guid conversationId, string memberId, CancellationToken cancellationToken);

    /// <summary>The message that this person already sent with this ID. Null also when they are not a member any more.</summary>
    Task<SentMessage?> FindSentAsync(Guid conversationId, string senderId, Guid clientMessageId, CancellationToken cancellationToken);
}

/// <param name="Message">The saved message.</param>
/// <param name="IsVisible">False when this person left the chat after sending it and joined again. Then they must not get it.</param>
public sealed record SentMessage(MessageView Message, bool IsVisible);

/// <summary>A chat as it is while nobody else can add a message. Disposing without a commit undoes the changes.</summary>
public interface IChatTransaction : IAsyncDisposable
{
    /// <summary>The place of the last message, or 0.</summary>
    long LastSeq { get; }

    DateTimeOffset? LastMessageAt { get; }

    /// <summary>Everyone who sees the next message, the sender included.</summary>
    IReadOnlyList<string> MemberIds { get; }

    /// <summary>Saves the message and makes it the last one of the chat.</summary>
    Task AddAsync(TextMessage message, CancellationToken cancellationToken);

    /// <summary>After it the transaction holds no lock and no connection.</summary>
    Task CommitAsync(CancellationToken cancellationToken);
}
