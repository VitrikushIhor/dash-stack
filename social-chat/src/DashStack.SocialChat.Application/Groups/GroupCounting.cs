using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Groups;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Application.Groups;

internal static class GroupCounting
{
    /// <summary>
    /// Why this person cannot do all of this now, or null. Call it last, so the limit changes no other answer, and after
    /// <see cref="IGroupRepository.BeginCountingAsync"/>.
    /// </summary>
    /// <param name="groups">Where the actions are.</param>
    /// <param name="limits">The limits of a day.</param>
    /// <param name="userId">Who acts.</param>
    /// <param name="now">The current time.</param>
    /// <param name="actions">What and how many at once. Never more than the limit, otherwise no time would help.</param>
    /// <param name="cancellationToken">Ends the work.</param>
    public static async Task<Failure?> CheckLimitsAsync(
        this IGroupRepository groups,
        GroupLimits limits,
        string userId,
        DateTimeOffset now,
        IReadOnlyList<(GroupAction Action, int Count)> actions,
        CancellationToken cancellationToken)
    {
        Failure? latest = null;
        foreach (var (action, count) in actions)
        {
            // All of them fit when this one, counted from the newest, is out of the window.
            var number = limits.PerDay(action) - count + 1;
            var lastCounted = await groups.FindActionTimeAsync(userId, action, number, cancellationToken);
            if (DailyRequestLimit.FindNextTime(lastCounted, now) is { } next && (latest is null || next > latest.NextAttemptAt))
            {
                latest = new Failure(ErrorCode.RateLimited) { NextAttemptAt = next, LimitedAction = action };
            }
        }

        return latest;
    }
}
