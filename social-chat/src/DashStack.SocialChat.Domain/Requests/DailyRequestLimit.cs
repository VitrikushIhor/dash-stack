namespace DashStack.SocialChat.Domain.Requests;

/// <summary>
/// How many requests a person can send in any 24 hours. Every sent request counts, whatever happened to it later: otherwise
/// the limit would tell the sender about a decline, and cancelling would give a new attempt.
/// </summary>
public sealed record DailyRequestLimit(int Count)
{
    public static readonly TimeSpan Window = TimeSpan.FromHours(24);

    /// <summary>When I can send the next request, or null when I can send it now.</summary>
    /// <param name="lastCounted">When I sent the request number <see cref="Count"/>, counted from the newest one.</param>
    /// <param name="now">The current time.</param>
    public static DateTimeOffset? FindNextTime(DateTimeOffset? lastCounted, DateTimeOffset now) =>
        lastCounted + Window is { } next && now < next ? next : null;
}
