using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Domain.Groups;

/// <summary>
/// An invite to a group. Only the invited person knows that it was declined: for everyone else it stays open until it
/// expires, and it keeps its place in the group so long. A free place would tell the owner about the decline.
/// </summary>
public sealed record GroupInvite
{
    public static readonly TimeSpan Life = TimeSpan.FromDays(14);

    public required Guid Id { get; init; }

    public required Guid GroupId { get; init; }

    /// <summary>Who sent it. This person can have left the group since; the invite stays.</summary>
    public required string InviterId { get; init; }

    public required string InviteeId { get; init; }

    public required DateTimeOffset SentAt { get; init; }

    public required DateTimeOffset ExpiresAt { get; init; }

    /// <summary>As it is stored: it can be PENDING after the end, and it tells a decline. Only the invited person gets <see cref="StatusAt"/>.</summary>
    public required RequestStatus Status { get; init; }

    public static GroupInvite Create(Guid groupId, string inviterId, string inviteeId, DateTimeOffset now) => new()
    {
        Id = Guid.CreateVersion7(now),
        GroupId = groupId,
        InviterId = inviterId,
        InviteeId = inviteeId,
        SentAt = SavedTime.Of(now),
        ExpiresAt = SavedTime.Of(now) + Life,
        Status = RequestStatus.Pending,
    };

    /// <summary>The state for the invited person. Expiry needs no background job.</summary>
    public RequestStatus StatusAt(DateTimeOffset now) => Status == RequestStatus.Pending && now >= ExpiresAt ? RequestStatus.Expired : Status;

    /// <summary>
    /// Accepting again changes nothing while the person is a member. Who left or was removed needs a new invite.
    /// </summary>
    public Result<GroupInvite> Accept(Group group, int maxPeople, DateTimeOffset now)
    {
        if (Status == RequestStatus.Accepted && group.Has(InviteeId))
        {
            return this;
        }

        if (CheckOpen(now) is { } failure)
        {
            return failure;
        }

        // An open invite has a place, so this happens only when the limit got smaller since. The invite stays open.
        return group.Members.Count < maxPeople
            ? this with { Status = RequestStatus.Accepted }
            : new Failure(ErrorCode.GroupFull);
    }

    /// <summary>The same answer twice is fine, for example after a lost response.</summary>
    public Result<GroupInvite> Decline(DateTimeOffset now)
    {
        if (Status == RequestStatus.Declined)
        {
            return this;
        }

        return CheckOpen(now) is { } failure ? failure : this with { Status = RequestStatus.Declined };
    }

    private Failure? CheckOpen(DateTimeOffset now) =>
        StatusAt(now) is var status && status == RequestStatus.Pending ? null : new Failure(ErrorCode.NoLongerActive) { Status = status };
}
