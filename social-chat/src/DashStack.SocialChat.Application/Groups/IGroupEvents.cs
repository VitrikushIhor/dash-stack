using DashStack.SocialChat.Domain.Groups;

namespace DashStack.SocialChat.Application.Groups;

/// <summary>
/// Tells every open tab of people about a change in a group. Call it after the commit. It never throws and does not wait
/// until the tabs have read the event: REST shows the same, so a lost event loses nothing.
/// </summary>
public interface IGroupEvents
{
    void InviteReceived(string inviteeId, GroupInviteView invite);

    void GroupUpdated(IReadOnlyList<string> memberIds, GroupUpdate update);

    void MembershipChanged(IReadOnlyList<string> userIds, MembershipChange change);
}

/// <summary>A group has a new name.</summary>
public sealed record GroupUpdate(Guid ConversationId, string Title);

/// <summary>Somebody came or went.</summary>
/// <param name="ConversationId">The group.</param>
/// <param name="UserId">Who came or went.</param>
/// <param name="Kind">What happened.</param>
/// <param name="OwnerId">The owner after the change. Null when the group is deleted, because nobody is left.</param>
/// <param name="MemberCount">Number of members after the change.</param>
public sealed record MembershipChange(Guid ConversationId, string UserId, MembershipChangeKind Kind, string? OwnerId, int MemberCount)
{
    internal static MembershipChange Create(Group after, string userId, MembershipChangeKind kind) =>
        new(after.Id, userId, kind, after.Owner?.UserId, after.Members.Count);
}

public enum MembershipChangeKind
{
    /// <summary>Accepted an invite.</summary>
    Joined,

    /// <summary>Left the group.</summary>
    Left,

    /// <summary>Was removed by the owner.</summary>
    Removed,
}
