using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Application.Requests;
using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Application.Partners;

/// <summary>
/// Reads the profile of another person. A hidden profile looks the same as one that does not exist, unless a request or a
/// chat makes the person visible.
/// </summary>
public sealed class GetPartnerHandler(
    IProfileRepository profiles,
    IPartnerRepository partners,
    IRequestRepository requests,
    IConversationRepository conversations,
    TimeProvider time)
{
    public async Task<Result<Partner>> HandleAsync(CurrentUser user, string partnerId, CancellationToken cancellationToken)
    {
        if (await profiles.FindMineAsync(user.Id, cancellationToken) is not { } mine)
        {
            return new Failure(ErrorCode.ProfileRequired);
        }

        if (partnerId == user.Id || await partners.FindAsync(partnerId, cancellationToken) is not { } partner)
        {
            return new Failure(ErrorCode.NotFound);
        }

        var now = time.GetUtcNow();
        var contact = new Contact(
            user.Id,
            await requests.FindBetweenAsync(user.Id, [partnerId], now - ChatRequest.Wait, cancellationToken),
            await conversations.FindDirectAsync(UserPair.Of(user.Id, partnerId), cancellationToken));

        return partner.IsDiscoverable || contact.MakesVisible
            ? Partner.Create(partner, mine.Profile, contact, now)
            : new Failure(ErrorCode.NotFound);
    }
}
