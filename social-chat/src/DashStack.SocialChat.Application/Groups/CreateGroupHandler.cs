using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Application.Requests;
using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Groups;

namespace DashStack.SocialChat.Application.Groups;

/// <summary>What a person typed, before any check.</summary>
public sealed record CreateGroupCommand(string? Title, IReadOnlyList<string?> InviteeIds);

/// <summary>Creates a group and invites people to it, all or nothing. The creator is the owner.</summary>
public sealed class CreateGroupHandler(
    IProfileRepository profiles,
    IGroupRepository groups,
    IGroupReader reader,
    IGroupEvents events,
    IMessageEvents messageEvents,
    GroupLimits limits,
    TimeProvider time)
{
    public async Task<Result<OpenedChat>> HandleAsync(CurrentUser user, CreateGroupCommand command, CancellationToken cancellationToken)
    {
        var title = GroupTitle.Read(command.Title, out var titleError);
        FieldError[] errors =
        [
            .. QueryValue.Named(nameof(command.Title), titleError),
            .. QueryValue.Named(nameof(command.InviteeIds), InviteeList.Check(command.InviteeIds, user.Id, limits)),
        ];
        if (errors is not [])
        {
            return new Failure(ErrorCode.ValidationFailed, errors);
        }

        if (await profiles.FindMineAsync(user.Id, cancellationToken) is null)
        {
            return new Failure(ErrorCode.ProfileRequired);
        }

        // CH-B13: a person with chat turned off gets CHAT_DISABLED here.
        List<string> inviteeIds = [.. command.InviteeIds.OfType<string>()];
        Group group;
        List<GroupInvite> invites;
        IReadOnlyDictionary<string, GroupPerson> people;
        await using (var transaction = await groups.BeginCountingAsync(user.Id, cancellationToken))
        {
            // CH-B10: a block between the two people counts like no chat.
            if (await groups.CountPartnersAsync(user.Id, inviteeIds, cancellationToken) < inviteeIds.Count)
            {
                return new Failure(ErrorCode.NotAllowed);
            }

            var now = time.GetUtcNow();
            if (await groups.CheckLimitsAsync(
                    limits,
                    user.Id,
                    now,
                    [(GroupAction.Create, 1), (GroupAction.Invite, inviteeIds.Count)],
                    cancellationToken) is { } failure)
            {
                return failure;
            }

            group = Group.Create(user.Id, title, now);
            invites = [.. inviteeIds.Select(id => GroupInvite.Create(group.Id, user.Id, id, now))];
            people = await reader.FindPeopleAsync([user.Id], cancellationToken);
            await groups.AddGroupAsync(group, cancellationToken);
            await groups.AddInvitesAsync(invites, cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }

        var members = new[] { new StoredMember(user.Id, MemberRole.Owner) }.Describe(people);
        invites.ForEach(invite => events.InviteReceived(invite.InviteeId, GroupInviteView.Create(invite, title, members, people)));
        messageEvents.GroupChanged(group);
        return new OpenedChat(group.Id);
    }
}
