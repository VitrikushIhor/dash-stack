namespace DashStack.SocialChat.Domain.Conversations;

/// <summary>What the app of the sender sent, before any check. <see cref="NewMessage.Create"/> turns it into a message.</summary>
public sealed record MessageDraft
{
    public string? ConversationId { get; init; }

    public string? ClientMessageId { get; init; }

    public string? Body { get; init; }
}
