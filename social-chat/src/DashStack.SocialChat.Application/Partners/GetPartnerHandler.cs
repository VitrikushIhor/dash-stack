using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Application.Partners;

/// <summary>Reads the profile of another person. A hidden profile looks the same as one that does not exist.</summary>
public sealed class GetPartnerHandler(IProfileRepository profiles, IPartnerRepository partners, TimeProvider time)
{
    public async Task<Result<Partner>> HandleAsync(CurrentUser user, string partnerId, CancellationToken cancellationToken)
    {
        if (await profiles.FindMineAsync(user.Id, cancellationToken) is not { } mine)
        {
            return new Failure(ErrorCode.ProfileRequired);
        }

        if (await partners.FindAsync(user.Id, partnerId, cancellationToken) is not { } partner)
        {
            return new Failure(ErrorCode.NotFound);
        }

        return Partner.Create(partner, mine.Profile, time.GetUtcNow());
    }
}
