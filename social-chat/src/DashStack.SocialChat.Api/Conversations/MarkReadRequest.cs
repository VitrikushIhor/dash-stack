using DashStack.SocialChat.Application.Conversations;

namespace DashStack.SocialChat.Api.Conversations;

/// <summary>The argument of MarkRead.</summary>
internal sealed record MarkReadRequest
{
    public string? ConversationId { get; init; }

    public long? Seq { get; init; }

    public MarkReadCommand ToCommand() => new(ConversationId, Seq);
}
