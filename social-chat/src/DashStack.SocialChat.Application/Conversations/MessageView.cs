using DashStack.SocialChat.Domain.Conversations;

namespace DashStack.SocialChat.Application.Conversations;

/// <summary>A message as the members see it.</summary>
/// <param name="Id">ID of the message.</param>
/// <param name="ConversationId">The chat.</param>
/// <param name="Seq">Place in the chat, from 1 and without gaps.</param>
/// <param name="Kind">TEXT when a member wrote it, SYSTEM when it says what happened in a group.</param>
/// <param name="SenderId">Who wrote it. Always there for TEXT, also when the account was deleted.</param>
/// <param name="ClientMessageId">The ID that the app of the sender gave the message. Null for the introduction of a request.</param>
/// <param name="Body">Plain text. Null for TEXT means that it was erased with the account of the sender.</param>
/// <param name="CreatedAt">When it was saved.</param>
public sealed record MessageView(
    Guid Id,
    Guid ConversationId,
    long Seq,
    MessageKind Kind,
    string? SenderId,
    Guid? ClientMessageId,
    string? Body,
    DateTimeOffset CreatedAt)
{
    internal static MessageView Create(Guid conversationId, TextMessage message) => new(
        message.Id,
        conversationId,
        message.Seq,
        MessageKind.Text,
        message.SenderId,
        message.ClientMessageId,
        message.Body,
        message.CreatedAt);
}

/// <summary>A part of the history.</summary>
/// <param name="Items">The oldest first, whatever the direction of reading is.</param>
/// <param name="HasMore">
/// There are more messages in the direction of reading: newer ones with <c>afterSeq</c>, older ones otherwise.
/// </param>
public sealed record MessagePage(IReadOnlyList<MessageView> Items, bool HasMore);
