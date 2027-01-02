using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Groups;

namespace DashStack.SocialChat.Application.Groups;

/// <summary>
/// Takes a person out of a group: the owner removes someone, or a member leaves. The one who goes loses access with the commit.
/// The last one who leaves deletes the group.
/// </summary>
public sealed class RemoveMemberHandler(IGroupRepository groups, IGroupEvents events, IMessageEvents messageEvents, TimeProvider time)
{
    public async Task<Result<Group>> HandleAsync(CurrentUser user, Guid groupId, string memberId, CancellationToken cancellationToken)
    {
        Group before;
        Group after;
        await using (var transaction = await groups.BeginAsync(cancellationToken))
        {
            if (await groups.LockGroupAsync(groupId, user.Id, cancellationToken) is not { } group)
            {
                return new Failure(ErrorCode.NotFound);
            }

            before = group;
            if (group.CheckRemoval(user.Id, memberId) is { } failure)
            {
                return failure;
            }

            // CH-B12 deletes an account with the same two steps in each group of the person, who is the actor too.
            after = group.Remove(user.Id, memberId, time.GetUtcNow());
            await groups.SaveAsync(group, after, cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }

        // Also to the one who is not a member any more: an open group must close. It is the last event about it for them.
        var kind = memberId == user.Id ? MembershipChangeKind.Left : MembershipChangeKind.Removed;
        events.MembershipChanged([.. before.MemberIds], MembershipChange.Create(after, memberId, kind));
        messageEvents.GroupChanged(after);
        return after;
    }
}
