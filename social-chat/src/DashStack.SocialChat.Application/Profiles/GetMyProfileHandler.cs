using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Application.Profiles;

/// <summary>Reads my profile. Reading it also counts as activity.</summary>
public sealed class GetMyProfileHandler(IProfileRepository profiles, TimeProvider time)
{
    /// <summary>Other people see activity as a day or a week, so an hour is exact enough and saves a write on most reads.</summary>
    public static readonly TimeSpan ActivityPrecision = TimeSpan.FromHours(1);

    public async Task<Result<MyProfile>> HandleAsync(CurrentUser user, CancellationToken cancellationToken)
    {
        if (await profiles.FindMineAsync(user.Id, cancellationToken) is not { } stored)
        {
            return new Failure(ErrorCode.ProfileRequired);
        }

        var now = time.GetUtcNow();
        if (now - stored.LastActiveAt >= ActivityPrecision)
        {
            await profiles.RecordActivityAsync(user.Id, now, cancellationToken);
        }

        return stored.Profile;
    }
}
