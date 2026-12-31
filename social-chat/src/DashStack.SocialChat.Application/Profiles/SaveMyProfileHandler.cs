using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.Application.Profiles;

/// <summary>Creates my profile or replaces all of it.</summary>
public sealed class SaveMyProfileHandler(IProfileRepository profiles, TimeProvider time)
{
    public async Task<Result<MyProfile>> HandleAsync(CurrentUser user, ProfileDraft draft, CancellationToken cancellationToken)
    {
        var result = Profile.Create(user.Id, draft);
        if (!result.IsSuccess)
        {
            return result.Failure;
        }

        var profile = result.Value;
        await profiles.SaveAsync(profile, time.GetUtcNow(), cancellationToken);

        return new MyProfile(
            profile.DisplayName,
            profile.AvatarKey,
            profile.About,
            profile.TimeZone,
            profile.NativeLanguages,
            profile.LearningLanguage,
            profile.LearningLevel,
            profile.Interests,
            profile.IsDiscoverable,
            profile.ShowsPresence);
    }
}
