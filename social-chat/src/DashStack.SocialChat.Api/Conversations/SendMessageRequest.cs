using DashStack.SocialChat.Domain.Conversations;

namespace DashStack.SocialChat.Api.Conversations;

// Every property accepts null and any text, so NewMessage.Create can name each wrong field.
/// <summary>The argument of SendMessage.</summary>
internal sealed record SendMessageRequest
{
    public string? ConversationId { get; init; }

    public string? ClientMessageId { get; init; }

    public string? Body { get; init; }

    public MessageDraft ToDraft() => new() { ConversationId = ConversationId, ClientMessageId = ClientMessageId, Body = Body };
}
