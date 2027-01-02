using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Application.Groups;

/// <summary>Reads the open invites of a group. Only its owner sees them.</summary>
public sealed class GetSentInvitesHandler(IGroupReader reader, TimeProvider time)
{
    public async Task<Result<SentInviteList>> HandleAsync(CurrentUser user, Guid groupId, CancellationToken cancellationToken)
    {
        var members = (await reader.ListMembersAsync([groupId], cancellationToken))[groupId];
        if (members.SingleOrDefault(member => member.UserId == user.Id) is not { } me)
        {
            return new Failure(ErrorCode.NotFound);
        }

        return me.Role == MemberRole.Owner
            ? await reader.ListSentAsync(groupId, time.GetUtcNow(), cancellationToken)
            : new Failure(ErrorCode.NotAllowed);
    }
}

internal static class SentInvites
{
    public static async Task<SentInviteList> ListSentAsync(this IGroupReader reader, Guid groupId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var invites = await reader.ListSentInvitesAsync(groupId, now, cancellationToken);
        var people = await reader.FindPeopleAsync([.. invites.Select(invite => invite.InviteeId)], cancellationToken);

        // An invite is deleted with the profile of its person. One that is deleted between the two queries is left out.
        return new SentInviteList(
        [
            .. invites.Where(invite => people.ContainsKey(invite.InviteeId))
                .Select(invite => new SentInviteView(invite.Id, people[invite.InviteeId], invite.SentAt, invite.ExpiresAt)),
        ]);
    }
}
