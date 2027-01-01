using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Text;

namespace DashStack.SocialChat.Domain.Conversations;

/// <summary>A checked text that has no place in its chat yet.</summary>
/// <param name="ConversationId">The chat. An empty ID, which no chat has, when the draft has no readable one.</param>
/// <param name="SenderId">Who writes.</param>
/// <param name="ClientMessageId">The ID from the app of the sender. The same one never makes two messages in a chat.</param>
/// <param name="Body">Plain text without spaces around it.</param>
public sealed record NewMessage(Guid ConversationId, string SenderId, Guid ClientMessageId, string Body)
{
    /// <summary>
    /// Names every wrong field at once. A malformed chat ID is not one of them: it gets the same answer as an unknown one.
    /// </summary>
    public static Result<NewMessage> Create(string senderId, MessageDraft draft)
    {
        var body = draft.Body?.Trim() ?? "";
        var isId = Guid.TryParseExact(draft.ClientMessageId, "D", out var clientMessageId);
        var errors = new List<FieldError>();
        if (!isId)
        {
            var isMissing = string.IsNullOrWhiteSpace(draft.ClientMessageId);
            errors.Add(new FieldError(nameof(draft.ClientMessageId), isMissing ? FieldErrorReason.Required : FieldErrorReason.NotSupported));
        }

        if (CheckBody(body) is { } reason)
        {
            errors.Add(new FieldError(nameof(draft.Body), reason));
        }

        return errors.Count > 0
            ? new Failure(ErrorCode.ValidationFailed, errors)
            : new NewMessage(
                Guid.TryParseExact(draft.ConversationId, "D", out var conversationId) ? conversationId : Guid.Empty,
                senderId,
                clientMessageId,
                body);
    }

    /// <summary>Puts the message after the last one of the chat. Call it while nobody else can add one.</summary>
    /// <param name="lastSeq">The place of the last message, or 0.</param>
    /// <param name="lastMessageAt">When the last message was saved.</param>
    /// <param name="now">The current time.</param>
    public TextMessage PlaceAfter(long lastSeq, DateTimeOffset? lastMessageAt, DateTimeOffset now)
    {
        // The clock of another instance can be ahead. The times of a chat never go back.
        var createdAt = lastMessageAt > now ? lastMessageAt.Value : now;
        // PostgreSQL keeps microseconds. The answer and the event have the same time as the history.
        createdAt = createdAt.AddTicks(-(createdAt.Ticks % TimeSpan.TicksPerMicrosecond));
        return new TextMessage(Guid.CreateVersion7(now), lastSeq + 1, SenderId, Body, createdAt) { ClientMessageId = ClientMessageId };
    }

    private static FieldErrorReason? CheckBody(string body) =>
        UserText.IsVisible(body) ? UserText.CheckText(body, TextMessage.MaxLength) : FieldErrorReason.Required;
}
