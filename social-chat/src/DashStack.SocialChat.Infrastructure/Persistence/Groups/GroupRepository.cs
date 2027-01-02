using DashStack.SocialChat.Application.Groups;
using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Groups;
using DashStack.SocialChat.Domain.Requests;
using DashStack.SocialChat.Infrastructure.Persistence.Conversations;
using Microsoft.EntityFrameworkCore;

namespace DashStack.SocialChat.Infrastructure.Persistence.Groups;

internal sealed class GroupRepository(SocialChatDbContext database) : IGroupRepository
{
    public async Task<IGroupTransaction> BeginAsync(CancellationToken cancellationToken) =>
        new LockedTransaction(await database.Database.BeginTransactionAsync(cancellationToken));

    public async Task<IGroupTransaction> BeginCountingAsync(string userId, CancellationToken cancellationToken) =>
        await database.Database.BeginLockedAsync(() => database.Database.LockPersonAsync(userId, cancellationToken), cancellationToken);

    public async Task<Group?> LockGroupAsync(Guid groupId, string userId, CancellationToken cancellationToken)
    {
        // The same lock as IMessageRepository.LockChatAsync. A stranger never makes the members wait.
        var rows = await database.Conversations
            .FromSql(
                $"""
                SELECT * FROM conversations
                WHERE id = {groupId}
                    AND kind = 'GROUP'
                    AND (
                        EXISTS (SELECT FROM conversation_members WHERE conversation_id = {groupId} AND user_id = {userId})
                        OR EXISTS (SELECT FROM group_invites WHERE conversation_id = {groupId} AND invitee_id = {userId}))
                FOR UPDATE
                """)
            .AsNoTracking()
            .ToListAsync(cancellationToken);
        if (rows is not [var chat])
        {
            return null;
        }

        // A new statement, because the one above saw the members as they were before the wait.
        var members = await database.ConversationMembers
            .Where(member => member.ConversationId == groupId)
            .Select(member => new GroupMember(member.UserId, member.Role, member.JoinedSeq, member.JoinedAt))
            .ToListAsync(cancellationToken);
        return new Group(
            groupId,
            chat.Title!,
            chat.LastSeq,
            chat.LastMessageAt,
            [.. members.OrderBy(member => member.JoinedAt).ThenBy(member => member.UserId, StringComparer.Ordinal)]);
    }

    // Two conditions, so each one is a lookup of a pair in the unique index.
    public Task<int> CountPartnersAsync(string userId, IReadOnlyCollection<string> otherIds, CancellationToken cancellationToken) =>
        database.Profiles.CountAsync(
            profile => otherIds.Contains(profile.UserId)
                && (database.Conversations.Any(chat => chat.UserLowId == userId && chat.UserHighId == profile.UserId)
                    || database.Conversations.Any(chat => chat.UserLowId == profile.UserId && chat.UserHighId == userId)),
            cancellationToken);

    public Task<DateTimeOffset?> FindActionTimeAsync(string userId, GroupAction action, int number, CancellationToken cancellationToken) =>
        database.GroupActions
            .Where(row => row.UserId == userId && row.Action == action)
            .OrderByDescending(row => row.CreatedAt)
            .Skip(number - 1)
            .Select(row => (DateTimeOffset?)row.CreatedAt)
            .FirstOrDefaultAsync(cancellationToken);

    public Task<GroupInvite?> FindInviteAsync(Guid id, CancellationToken cancellationToken) =>
        database.GroupInvites.AsNoTracking()
            .Where(row => row.Id == id)
            .Select(GroupInviteQueries.ToInvite)
            .SingleOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyList<string>> ListInvitedAsync(Guid groupId, DateTimeOffset now, CancellationToken cancellationToken) =>
        await database.GroupInvites.OpenForOwner(groupId, now).Select(row => row.InviteeId).ToListAsync(cancellationToken);

    public async Task AddGroupAsync(Group group, CancellationToken cancellationToken)
    {
        var owner = group.Members[0];
        database.Conversations.Add(new ConversationRow
        {
            Id = group.Id,
            Kind = ConversationKind.Group,
            Title = group.Title,
            LastSeq = group.LastSeq,
            LastMessageAt = group.LastMessageAt,
            CreatedAt = owner.JoinedAt,
            Members = [ToRow(group.Id, owner)],
            Messages = [.. group.NewMessages.Select(message => ToRow(group.Id, message))],
        });
        await CountAsync(owner.UserId, GroupAction.Create, 1, owner.JoinedAt, cancellationToken);
    }

    public async Task AddInvitesAsync(IReadOnlyList<GroupInvite> invites, CancellationToken cancellationToken)
    {
        if (invites is not [var first, ..])
        {
            return;
        }

        // Only one can be PENDING, and a row that ran out of time still is.
        List<string> inviteeIds = [.. invites.Select(invite => invite.InviteeId)];
        await database.GroupInvites
            .Where(row => row.ConversationId == first.GroupId
                && inviteeIds.Contains(row.InviteeId)
                && row.Status == RequestStatus.Pending
                && row.ExpiresAt <= first.SentAt)
            .ExecuteUpdateAsync(update => update.SetProperty(row => row.Status, RequestStatus.Expired), cancellationToken);

        database.GroupInvites.AddRange(invites.Select(invite => new GroupInviteRow
        {
            Id = invite.Id,
            ConversationId = invite.GroupId,
            InviterId = invite.InviterId,
            InviteeId = invite.InviteeId,
            Status = invite.Status,
            CreatedAt = invite.SentAt,
            ExpiresAt = invite.ExpiresAt,
        }));
        await CountAsync(first.InviterId, GroupAction.Invite, invites.Count, first.SentAt, cancellationToken);
    }

    public Task UpdateInviteAsync(GroupInvite invite, CancellationToken cancellationToken) =>
        database.GroupInvites
            .Where(row => row.Id == invite.Id)
            .ExecuteUpdateAsync(update => update.SetProperty(row => row.Status, invite.Status), cancellationToken);

    public async Task SaveAsync(Group before, Group after, CancellationToken cancellationToken)
    {
        if (after.Members is [])
        {
            // The members, the messages and the invites go with it.
            await database.Conversations.Where(row => row.Id == after.Id).ExecuteDeleteAsync(cancellationToken);
            return;
        }

        List<string> goneIds = [.. before.MemberIds.Except(after.MemberIds)];
        if (goneIds is not [])
        {
            await database.ConversationMembers
                .Where(row => row.ConversationId == after.Id && goneIds.Contains(row.UserId))
                .ExecuteDeleteAsync(cancellationToken);
        }

        // After the old owner is gone, because the index allows only one.
        if (after.Owner is { } owner && owner.UserId != before.Owner?.UserId)
        {
            await database.ConversationMembers
                .Where(row => row.ConversationId == after.Id && row.UserId == owner.UserId)
                .ExecuteUpdateAsync(update => update.SetProperty(row => row.Role, owner.Role), cancellationToken);
        }

        database.ConversationMembers.AddRange(after.Members.Where(member => !before.Has(member.UserId)).Select(member => ToRow(after.Id, member)));
        database.Messages.AddRange(after.NewMessages.Select(message => ToRow(after.Id, message)));
        await database.SaveChangesAsync(cancellationToken);
        await database.Conversations
            .Where(row => row.Id == after.Id)
            .ExecuteUpdateAsync(
                update => update
                    .SetProperty(row => row.Title, after.Title)
                    .SetProperty(row => row.LastSeq, after.LastSeq)
                    .SetProperty(row => row.LastMessageAt, after.LastMessageAt),
                cancellationToken);
    }

    private static ConversationMemberRow ToRow(Guid groupId, GroupMember member) => new()
    {
        ConversationId = groupId,
        UserId = member.UserId,
        Kind = ConversationKind.Group,
        Role = member.Role,
        JoinedSeq = member.JoinedSeq,
        JoinedAt = member.JoinedAt,
    };

    private static MessageRow ToRow(Guid groupId, SystemMessage message) => new()
    {
        Id = message.Id,
        ConversationId = groupId,
        Seq = message.Seq,
        Kind = MessageKind.System,
        SenderId = message.ActorId,
        Body = message.Title,
        Event = message.Event,
        SubjectId = message.SubjectId,
        CreatedAt = message.CreatedAt,
    };

    /// <summary>Also saves what was added before. Rows that no limit needs any more are deleted, so they never pile up.</summary>
    private async Task CountAsync(string userId, GroupAction action, int count, DateTimeOffset now, CancellationToken cancellationToken)
    {
        var start = now - DailyRequestLimit.Window;
        await database.GroupActions.Where(row => row.UserId == userId && row.CreatedAt <= start).ExecuteDeleteAsync(cancellationToken);
        database.GroupActions.AddRange(Enumerable.Range(0, count).Select(_ => new GroupActionRow
        {
            Id = Guid.CreateVersion7(now),
            UserId = userId,
            Action = action,
            CreatedAt = now,
        }));
        await database.SaveChangesAsync(cancellationToken);
    }
}
