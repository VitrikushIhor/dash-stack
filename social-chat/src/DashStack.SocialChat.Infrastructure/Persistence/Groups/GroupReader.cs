using DashStack.SocialChat.Application.Groups;
using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Groups;
using DashStack.SocialChat.Infrastructure.Persistence.Profiles;
using Microsoft.EntityFrameworkCore;

namespace DashStack.SocialChat.Infrastructure.Persistence.Groups;

internal sealed class GroupReader(SocialChatDbContext database) : IGroupReader
{
    private static readonly Func<GroupInviteRow, GroupInvite> ReadInvite = GroupInviteQueries.ToInvite.Compile();

    public async Task<ILookup<Guid, StoredMember>> ListMembersAsync(IReadOnlyCollection<Guid> groupIds, CancellationToken cancellationToken)
    {
        var members = await database.ConversationMembers.AsNoTracking()
            .Where(member => groupIds.Contains(member.ConversationId) && member.Kind == ConversationKind.Group)
            .OrderBy(member => member.JoinedAt)
            .ThenBy(member => member.UserId)
            .Select(member => new { member.ConversationId, member.UserId, member.Role })
            .ToListAsync(cancellationToken);
        return members.ToLookup(member => member.ConversationId, member => new StoredMember(member.UserId, member.Role));
    }

    // One query, so a parallel save cannot give the name of one version and the languages of another.
    public async Task<IReadOnlyDictionary<string, GroupPerson>> FindPeopleAsync(IReadOnlyCollection<string> userIds, CancellationToken cancellationToken) =>
        await database.Profiles.AsNoTracking()
            .AsSingleQuery()
            .Where(profile => userIds.Contains(profile.UserId))
            .Select(profile => new GroupPerson(
                profile.UserId,
                profile.DisplayName,
                profile.AvatarKey,
                profile.Languages
                    .Where(language => language.Kind == LanguageKind.Native)
                    .OrderBy(language => language.Position)
                    .Select(language => language.Language)
                    .ToList()))
            .ToDictionaryAsync(person => person.UserId, cancellationToken);

    public async Task<IReadOnlyList<GroupInvite>> ListSentInvitesAsync(Guid groupId, DateTimeOffset now, CancellationToken cancellationToken) =>
        await database.GroupInvites.AsNoTracking()
            .OpenForOwner(groupId, now)
            .OrderBy(row => row.CreatedAt)
            .ThenBy(row => row.Id)
            .Select(GroupInviteQueries.ToInvite)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<ReceivedInvite>> ListReceivedInvitesAsync(InviteSearch search, CancellationToken cancellationToken)
    {
        var open = database.GroupInvites.AsNoTracking().OpenForInvitee(search.UserId, search.Now);
        if (search.After is { } after)
        {
            open = open.Where(row => row.CreatedAt < after.SentAt || (row.CreatedAt == after.SentAt && row.Id < after.Id));
        }

        var page = await open
            .OrderByDescending(row => row.CreatedAt)
            .ThenByDescending(row => row.Id)
            .Take(search.Limit)
            .Select(row => new
            {
                Row = row,
                Title = database.Conversations.Where(chat => chat.Id == row.ConversationId).Select(chat => chat.Title).Single(),
            })
            .ToListAsync(cancellationToken);
        return [.. page.Select(item => new ReceivedInvite(ReadInvite(item.Row), item.Title!))];
    }

    public Task<int> CountReceivedInvitesAsync(string userId, DateTimeOffset now, CancellationToken cancellationToken) =>
        database.GroupInvites.OpenForInvitee(userId, now).CountAsync(cancellationToken);
}
