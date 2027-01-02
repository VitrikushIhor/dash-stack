using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Groups;

namespace DashStack.SocialChat.Application.Groups;

/// <summary>
/// Invites people to a group, all or nothing, and returns every open invite. Who is already a member or already invited is
/// left out and does not count, so a repeat after a lost answer changes nothing. That is also the answer for a person who
/// declined, because their invite still looks open to the owner.
/// </summary>
public sealed class InvitePeopleHandler(
    IGroupRepository groups,
    IGroupReader reader,
    IGroupEvents events,
    GroupLimits limits,
    TimeProvider time)
{
    public async Task<Result<SentInviteList>> HandleAsync(
        CurrentUser user,
        Guid groupId,
        IReadOnlyList<string?> inviteeIds,
        CancellationToken cancellationToken)
    {
        if (InviteeList.Check(inviteeIds, user.Id, limits) is { } reason)
        {
            return new Failure(ErrorCode.ValidationFailed, [new FieldError("InviteeIds", reason)]);
        }

        Group group;
        List<GroupInvite> invites;
        IReadOnlyDictionary<string, GroupPerson> people;
        SentInviteList open;
        await using (var transaction = await groups.BeginCountingAsync(user.Id, cancellationToken))
        {
            if (await groups.LockGroupAsync(groupId, user.Id, cancellationToken) is not { } locked)
            {
                return new Failure(ErrorCode.NotFound);
            }

            group = locked;
            if (group.CheckOwner(user.Id) is { } refusal)
            {
                return refusal;
            }

            var now = time.GetUtcNow();
            var invited = await groups.ListInvitedAsync(groupId, now, cancellationToken);
            List<string> newIds = [.. inviteeIds.OfType<string>().Where(id => !group.Has(id) && !invited.Contains(id))];
            if (await CheckAsync(group, invited.Count, newIds, now, cancellationToken) is { } failure)
            {
                return failure;
            }

            invites = [.. newIds.Select(id => GroupInvite.Create(groupId, user.Id, id, now))];
            await groups.AddInvitesAsync(invites, cancellationToken);

            // Before the commit, because after it nothing may fail any more.
            open = await reader.ListSentAsync(groupId, now, cancellationToken);
            people = await reader.FindPeopleAsync([.. group.MemberIds], cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }

        var members = group.Members.Select(member => new StoredMember(member.UserId, member.Role)).Describe(people);
        invites.ForEach(invite => events.InviteReceived(invite.InviteeId, GroupInviteView.Create(invite, group.Title, members, people)));
        return open;
    }

    private async Task<Failure?> CheckAsync(
        Group group,
        int invitedCount,
        List<string> newIds,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        if (newIds is [])
        {
            return null;
        }

        // CH-B10: a block between the two people counts like no chat.
        if (await groups.CountPartnersAsync(group.Owner!.UserId, newIds, cancellationToken) < newIds.Count)
        {
            return new Failure(ErrorCode.NotAllowed);
        }

        return group.Members.Count + invitedCount + newIds.Count > limits.PeoplePerGroup
            ? new Failure(ErrorCode.GroupFull)
            : await groups.CheckLimitsAsync(limits, group.Owner.UserId, now, [(GroupAction.Invite, newIds.Count)], cancellationToken);
    }
}
