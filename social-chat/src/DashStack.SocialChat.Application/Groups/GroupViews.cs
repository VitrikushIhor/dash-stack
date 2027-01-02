using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Groups;
using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.Application.Groups;

// Less than PublicProfile on purpose: these people can be strangers, and a hidden profile stays hidden. Whoever may see more
// of a person reads GET /v1/partners/{userId}.
/// <summary>What people in a group and people invited to it see of each other, also of a hidden profile.</summary>
public sealed record GroupPerson(
    string UserId,
    string DisplayName,
    string? AvatarKey,
    [property: CodeOf(typeof(Languages))] IReadOnlyList<string> NativeLanguages);

/// <summary>A member of a group.</summary>
/// <param name="UserId">Who.</param>
/// <param name="Role">OWNER or MEMBER. There is exactly one OWNER.</param>
/// <param name="Person">Null means that the account was deleted.</param>
public sealed record GroupMemberView(string UserId, MemberRole Role, GroupPerson? Person);

/// <summary>Everyone in a group.</summary>
/// <param name="Items">The one who joined first is first. When the owner leaves, the first of the others becomes the owner.</param>
public sealed record GroupMemberList(IReadOnlyList<GroupMemberView> Items);

// Never add the state: the owner must not learn about a decline.
/// <summary>An open invite as the owner sees it.</summary>
/// <param name="Id">ID of the invite.</param>
/// <param name="Person">Who is invited.</param>
/// <param name="SentAt">When it was sent.</param>
/// <param name="ExpiresAt">It can be accepted until this moment.</param>
public sealed record SentInviteView(Guid Id, GroupPerson Person, DateTimeOffset SentAt, DateTimeOffset ExpiresAt);

/// <summary>Everyone who is invited to a group and has not answered.</summary>
/// <param name="Items">The oldest invite first.</param>
public sealed record SentInviteList(IReadOnlyList<SentInviteView> Items);

// CH-B10: a flag that somebody whom I blocked is in the group belongs here. Only the invited person gets this view.
/// <summary>An invite to a group that waits for my answer.</summary>
/// <param name="Id">ID of the invite.</param>
/// <param name="Title">Name of the group.</param>
/// <param name="Inviter">Who invited me. This person can have left the group since. Null means that the account was deleted.</param>
/// <param name="Members">Everyone in the group now, the owner included. The one who joined first is first.</param>
/// <param name="SentAt">When it was sent.</param>
/// <param name="ExpiresAt">It can be accepted until this moment.</param>
public sealed record GroupInviteView(
    Guid Id,
    string Title,
    GroupPerson? Inviter,
    IReadOnlyList<GroupMemberView> Members,
    DateTimeOffset SentAt,
    DateTimeOffset ExpiresAt)
{
    internal static GroupInviteView Create(
        GroupInvite invite,
        string title,
        IReadOnlyList<GroupMemberView> members,
        IReadOnlyDictionary<string, GroupPerson> people) =>
        new(invite.Id, title, people.GetValueOrDefault(invite.InviterId), members, invite.SentAt, invite.ExpiresAt);
}

/// <summary>A part of my open invites.</summary>
/// <param name="Items">The newest first.</param>
/// <param name="NextCursor">Send it as <c>cursor</c> to get the next page. Null on the last page.</param>
/// <param name="TotalCount">Number of open invites on all pages.</param>
public sealed record GroupInvitePage(IReadOnlyList<GroupInviteView> Items, string? NextCursor, int TotalCount);

internal static class GroupMembers
{
    public static IReadOnlyList<GroupMemberView> Describe(this IEnumerable<StoredMember> members, IReadOnlyDictionary<string, GroupPerson> people) =>
        [.. members.Select(member => new GroupMemberView(member.UserId, member.Role, people.GetValueOrDefault(member.UserId)))];
}
