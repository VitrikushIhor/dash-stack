namespace DashStack.SocialChat.Domain.Profiles;

/// <summary>When a person was last active, as other people see it.</summary>
public enum ActivityRange
{
    Today,
    ThisWeek,
    Earlier,
}

public static class ActivityRanges
{
    private const int DaysInWeek = 7;

    /// <summary>
    /// Counts calendar days in UTC. With "the last 24 hours" the moment when TODAY ends would give away the exact time of
    /// the visit.
    /// </summary>
    public static ActivityRange Of(DateTimeOffset lastActiveAt, DateTimeOffset now) =>
        (now.UtcDateTime.Date - lastActiveAt.UtcDateTime.Date).Days switch
        {
            <= 0 => ActivityRange.Today,
            < DaysInWeek => ActivityRange.ThisWeek,
            _ => ActivityRange.Earlier,
        };
}
