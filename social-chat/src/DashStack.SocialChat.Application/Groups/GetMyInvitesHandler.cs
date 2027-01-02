using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Application.Requests;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Application.Groups;

/// <summary>Reads the invites that wait for my answer.</summary>
public sealed class GetMyInvitesHandler(IGroupReader reader, IInviteCursors cursors, TimeProvider time)
{
    public const int PageSize = 20;

    /// <param name="user">Who is invited.</param>
    /// <param name="cursor">All values from the address, because it can repeat a parameter.</param>
    /// <param name="cancellationToken">Ends the work.</param>
    public async Task<Result<GroupInvitePage>> HandleAsync(CurrentUser user, IReadOnlyList<string?> cursor, CancellationToken cancellationToken)
    {
        RequestPosition? after = null;
        if (QueryValue.Single(cursor, out var error) is { } text)
        {
            after = cursors.Read(user.Id, text);
            error = after is null ? FieldErrorReason.NotSupported : null;
        }

        if (error is not null)
        {
            return new Failure(ErrorCode.ValidationFailed, [new FieldError(nameof(cursor), error.Value)]);
        }

        // One more than a page shows whether there is a next one.
        var now = time.GetUtcNow();
        var found = await reader.ListReceivedInvitesAsync(new InviteSearch(user.Id, after, PageSize + 1, now), cancellationToken);
        var totalCount = await reader.CountReceivedInvitesAsync(user.Id, now, cancellationToken);
        var page = found.Take(PageSize).ToList();
        var members = await reader.ListMembersAsync([.. page.Select(item => item.Invite.GroupId)], cancellationToken);
        var people = await reader.FindPeopleAsync(
            [.. page.Select(item => item.Invite.InviterId).Concat(members.SelectMany(group => group).Select(member => member.UserId)).Distinct()],
            cancellationToken);

        // A group without members was deleted between the queries, and its invites with it.
        return new GroupInvitePage(
            [
                .. page.Where(item => members.Contains(item.Invite.GroupId))
                    .Select(item => GroupInviteView.Create(item.Invite, item.Title, members[item.Invite.GroupId].Describe(people), people)),
            ],
            found.Count > PageSize ? cursors.Write(user.Id, new RequestPosition(page[^1].Invite.SentAt, page[^1].Invite.Id)) : null,
            totalCount);
    }
}
