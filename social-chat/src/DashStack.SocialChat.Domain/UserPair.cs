namespace DashStack.SocialChat.Domain;

/// <summary>Two people in a fixed order, so the pair is the same whoever acts.</summary>
public sealed record UserPair
{
    private UserPair(string lowId, string highId) => (LowId, HighId) = (lowId, highId);

    public string LowId { get; }

    public string HighId { get; }

    public static UserPair Of(string userId, string otherId) =>
        string.CompareOrdinal(userId, otherId) < 0 ? new UserPair(userId, otherId) : new UserPair(otherId, userId);
}
