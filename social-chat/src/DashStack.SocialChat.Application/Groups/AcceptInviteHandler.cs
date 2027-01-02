using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Application.Requests;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Groups;

namespace DashStack.SocialChat.Application.Groups;

/// <summary>Joins a group. Accepting again returns the same group as long as the person is a member.</summary>
public sealed class AcceptInviteHandler(IGroupRepository groups, IGroupEvents events, GroupLimits limits, TimeProvider time)
{
    public async Task<Result<OpenedChat>> HandleAsync(CurrentUser user, Guid inviteId, CancellationToken cancellationToken)
    {
        // CH-B13: a person with chat turned off gets CHAT_DISABLED here. Declining stays possible.
        Group after;
        await using (var transaction = await groups.BeginAsync(cancellationToken))
        {
            if (await groups.LockInviteAsync(inviteId, user.Id, cancellationToken) is not (var invite, var group))
            {
                return new Failure(ErrorCode.NotFound);
            }

            var now = time.GetUtcNow();
            var accepted = invite.Accept(group, limits.PeoplePerGroup, now);
            if (!accepted.IsSuccess)
            {
                return accepted.Failure;
            }

            if (accepted.Value == invite)
            {
                return new OpenedChat(group.Id);
            }

            // CH-B15: a system message about joining that is added after this line has a later seq than joined_seq, so the
            // new member sees it too.
            after = group.Join(user.Id, now);
            await groups.UpdateInviteAsync(accepted.Value, cancellationToken);
            await groups.SaveMembersAsync(group, after, cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }

        events.MembershipChanged([.. after.MemberIds], MembershipChange.Create(after, user.Id, MembershipChangeKind.Joined));
        return new OpenedChat(after.Id);
    }
}
