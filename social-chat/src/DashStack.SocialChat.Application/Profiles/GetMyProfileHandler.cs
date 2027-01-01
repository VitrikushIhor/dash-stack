using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Application.Profiles;

/// <summary>Reads my profile. Reading it also counts as activity.</summary>
public sealed class GetMyProfileHandler(IProfileRepository profiles, TimeProvider time)
{
    public async Task<Result<MyProfile>> HandleAsync(CurrentUser user, CancellationToken cancellationToken)
    {
        if (await profiles.FindMineAsync(user.Id, cancellationToken) is not { } stored)
        {
            return new Failure(ErrorCode.ProfileRequired);
        }

        await profiles.RecordActivityIfOldAsync(user.Id, stored.LastActiveAt, time.GetUtcNow(), cancellationToken);

        return stored.Profile;
    }
}
