namespace DashStack.SocialChat.Application.Profiles;

/// <summary>The rule for actions that count as activity without saving the profile.</summary>
public static class ProfileActivity
{
    /// <summary>Other people see activity as a day or a week, so an hour is exact enough and saves a write on most reads.</summary>
    public static readonly TimeSpan Precision = TimeSpan.FromHours(1);

    public static Task RecordActivityIfOldAsync(
        this IProfileRepository profiles,
        string userId,
        DateTimeOffset lastActiveAt,
        DateTimeOffset now,
        CancellationToken cancellationToken) =>
        now - lastActiveAt >= Precision ? profiles.RecordActivityAsync(userId, now, cancellationToken) : Task.CompletedTask;
}
