using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Groups;

namespace DashStack.SocialChat.Application.Groups;

/// <summary>Declines an invite. Nobody is told. Declining again changes nothing.</summary>
public sealed class DeclineInviteHandler(IGroupRepository groups, TimeProvider time)
{
    public async Task<Result<GroupInvite>> HandleAsync(CurrentUser user, Guid inviteId, CancellationToken cancellationToken)
    {
        await using var transaction = await groups.BeginAsync(cancellationToken);
        if (await groups.LockInviteAsync(inviteId, user.Id, cancellationToken) is not (var invite, _))
        {
            return new Failure(ErrorCode.NotFound);
        }

        var declined = invite.Decline(time.GetUtcNow());
        if (declined.IsSuccess && declined.Value != invite)
        {
            await groups.UpdateInviteAsync(declined.Value, cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }

        return declined;
    }
}

internal static class LockedInvites
{
    /// <summary>
    /// My invite and its group, while nobody else can change them. Null for an invite of another person, an unknown one and
    /// one whose group is deleted.
    /// </summary>
    public static async Task<(GroupInvite Invite, Group Group)?> LockInviteAsync(
        this IGroupRepository groups,
        Guid inviteId,
        string userId,
        CancellationToken cancellationToken)
    {
        // A stranger must not make the members wait.
        if (await groups.FindInviteAsync(inviteId, cancellationToken) is not { } found || found.InviteeId != userId)
        {
            return null;
        }

        // Read again after the wait: another tab can have answered meanwhile.
        return await groups.LockGroupAsync(found.GroupId, userId, cancellationToken) is { } group
            && await groups.FindInviteAsync(inviteId, cancellationToken) is { } invite
                ? (invite, group)
                : null;
    }
}
