using System.Linq.Expressions;
using DashStack.SocialChat.Domain.Groups;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Infrastructure.Persistence.Groups;

internal static class GroupInviteQueries
{
    public static readonly Expression<Func<GroupInviteRow, GroupInvite>> ToInvite = row => new GroupInvite
    {
        Id = row.Id,
        GroupId = row.ConversationId,
        InviterId = row.InviterId,
        InviteeId = row.InviteeId,
        SentAt = row.CreatedAt,
        ExpiresAt = row.ExpiresAt,
        Status = row.Status,
    };

    /// <summary>
    /// Invites of a group that look open to everyone but the invited person: a declined one looks like one without an answer.
    /// </summary>
    public static IQueryable<GroupInviteRow> OpenForOwner(this IQueryable<GroupInviteRow> invites, Guid groupId, DateTimeOffset now) =>
        invites.Where(row => row.ConversationId == groupId
            && row.ExpiresAt > now
            && (row.Status == RequestStatus.Pending || row.Status == RequestStatus.Declined));

    public static IQueryable<GroupInviteRow> OpenForInvitee(this IQueryable<GroupInviteRow> invites, string userId, DateTimeOffset now) =>
        invites.Where(row => row.InviteeId == userId && row.ExpiresAt > now && row.Status == RequestStatus.Pending);
}
