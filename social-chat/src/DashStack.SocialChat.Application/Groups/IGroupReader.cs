using DashStack.SocialChat.Application.Requests;
using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Groups;

namespace DashStack.SocialChat.Application.Groups;

public interface IGroupReader
{
    /// <summary>Members of each group, the one who joined first is first. A one to one chat has no members here.</summary>
    Task<ILookup<Guid, StoredMember>> ListMembersAsync(IReadOnlyCollection<Guid> groupIds, CancellationToken cancellationToken);

    /// <summary>Also hidden profiles. A person without a profile is missing in the result.</summary>
    Task<IReadOnlyDictionary<string, GroupPerson>> FindPeopleAsync(IReadOnlyCollection<string> userIds, CancellationToken cancellationToken);

    /// <summary>Invites that look open to the owner, so also declined ones, the oldest first.</summary>
    Task<IReadOnlyList<GroupInvite>> ListSentInvitesAsync(Guid groupId, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>My open invites, the newest first.</summary>
    Task<IReadOnlyList<ReceivedInvite>> ListReceivedInvitesAsync(InviteSearch search, CancellationToken cancellationToken);

    Task<int> CountReceivedInvitesAsync(string userId, DateTimeOffset now, CancellationToken cancellationToken);
}

public sealed record StoredMember(string UserId, MemberRole Role);

public sealed record ReceivedInvite(GroupInvite Invite, string Title);

/// <summary>After is the last invite of the page before, or null for the first page.</summary>
public sealed record InviteSearch(string UserId, RequestPosition? After, int Limit, DateTimeOffset Now);
