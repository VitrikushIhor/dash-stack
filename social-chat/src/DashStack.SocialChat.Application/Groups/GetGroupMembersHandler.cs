using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Application.Groups;

/// <summary>Reads who is in a group, for its members.</summary>
public sealed class GetGroupMembersHandler(IGroupReader reader)
{
    public async Task<Result<GroupMemberList>> HandleAsync(CurrentUser user, Guid groupId, CancellationToken cancellationToken)
    {
        List<StoredMember> members = [.. (await reader.ListMembersAsync([groupId], cancellationToken))[groupId]];
        if (!members.Exists(member => member.UserId == user.Id))
        {
            return new Failure(ErrorCode.NotFound);
        }

        var people = await reader.FindPeopleAsync([.. members.Select(member => member.UserId)], cancellationToken);
        return new GroupMemberList(members.Describe(people));
    }
}
