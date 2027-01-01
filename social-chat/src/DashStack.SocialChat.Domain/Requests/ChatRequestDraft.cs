namespace DashStack.SocialChat.Domain.Requests;

/// <summary>What a person typed, before any check. <see cref="ChatRequest.Create"/> turns it into a request.</summary>
public sealed record ChatRequestDraft
{
    public string? RecipientId { get; init; }

    public string? Intro { get; init; }
}
