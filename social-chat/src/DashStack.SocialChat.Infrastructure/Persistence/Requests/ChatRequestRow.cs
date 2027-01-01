using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Infrastructure.Persistence.Requests;

internal sealed class ChatRequestRow
{
    public required Guid Id { get; init; }

    public required string SenderId { get; init; }

    public required string RecipientId { get; init; }

    /// <summary>The smaller of the two IDs. PostgreSQL fills both, for the index of one open request per pair.</summary>
    public string UserLowId { get; private set; } = "";

    public string UserHighId { get; private set; } = "";

    public required string Intro { get; init; }

    public required RequestStatus Status { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }

    public required DateTimeOffset ExpiresAt { get; init; }

    public Guid? ConversationId { get; init; }
}
