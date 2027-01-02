using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Groups;

namespace DashStack.SocialChat.Application.Groups;

/// <summary>Gives a group another name. The same name again changes nothing and tells nobody.</summary>
public sealed class RenameGroupHandler(IGroupRepository groups, IGroupEvents events)
{
    public async Task<Result<Group>> HandleAsync(CurrentUser user, Guid groupId, string? newTitle, CancellationToken cancellationToken)
    {
        var title = GroupTitle.Read(newTitle, out var error);
        if (error is not null)
        {
            return new Failure(ErrorCode.ValidationFailed, [new FieldError(nameof(Group.Title), error.Value)]);
        }

        Group group;
        await using (var transaction = await groups.BeginAsync(cancellationToken))
        {
            if (await groups.LockGroupAsync(groupId, user.Id, cancellationToken) is not { } locked)
            {
                return new Failure(ErrorCode.NotFound);
            }

            group = locked;
            if (group.CheckOwner(user.Id) is { } failure)
            {
                return failure;
            }

            if (group.Title == title)
            {
                return group;
            }

            await groups.RenameAsync(groupId, title, cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }

        events.GroupUpdated([.. group.MemberIds], new GroupUpdate(groupId, title));
        return group with { Title = title };
    }
}
