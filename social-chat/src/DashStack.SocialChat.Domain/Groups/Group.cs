using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Domain.Groups;

/// <summary>A private group as it is while nobody else can change it.</summary>
/// <param name="Id">ID of the chat.</param>
/// <param name="Title">See <see cref="GroupTitle"/>.</param>
/// <param name="LastSeq">The place of the last message, or 0.</param>
/// <param name="Members">The one who joined first is first. Empty only after the last one left.</param>
public sealed record Group(Guid Id, string Title, long LastSeq, IReadOnlyList<GroupMember> Members)
{
    public GroupMember? Owner => Members.SingleOrDefault(member => member.Role == MemberRole.Owner);

    public IEnumerable<string> MemberIds => Members.Select(member => member.UserId);

    public static Group Create(string ownerId, string title, DateTimeOffset now) =>
        new(Guid.CreateVersion7(now), title, LastSeq: 0, [new GroupMember(ownerId, MemberRole.Owner, JoinedSeq: 0, SavedTime.Of(now))]);

    public bool Has(string userId) => Find(userId) is not null;

    /// <summary>Why this person cannot do what only the owner can do, or null. A stranger must not learn that the group exists.</summary>
    public Failure? CheckOwner(string userId) => Find(userId)?.Role switch
    {
        MemberRole.Owner => null,
        MemberRole.Member => new Failure(ErrorCode.NotAllowed),
        _ => new Failure(ErrorCode.NotFound),
    };

    /// <summary>The owner removes anyone. Other people can only leave, which is removing themselves.</summary>
    public Failure? CheckRemoval(string actorId, string userId)
    {
        if (actorId != userId && CheckOwner(actorId) is { } failure)
        {
            return failure;
        }

        return Has(userId) ? null : new Failure(ErrorCode.NotFound);
    }

    /// <summary>The group with one more member, who sees the messages from now on.</summary>
    public Group Join(string userId, DateTimeOffset now)
    {
        // The clock of another instance can be ahead. Who joined later must have a later time, because it decides who
        // becomes the owner.
        var afterLast = Members[^1].JoinedAt.AddMicroseconds(1);
        var joinedAt = SavedTime.Of(now) is var time && time > afterLast ? time : afterLast;
        return this with { Members = [.. Members, new GroupMember(userId, MemberRole.Member, LastSeq, joinedAt)] };
    }

    /// <summary>The group without a member. When it was the owner, the one who has been here longest becomes the owner.</summary>
    public Group Remove(string userId)
    {
        List<GroupMember> rest = [.. Members.Where(member => member.UserId != userId)];
        if (rest.Count > 0 && rest.TrueForAll(member => member.Role != MemberRole.Owner))
        {
            rest[0] = rest[0] with { Role = MemberRole.Owner };
        }

        return this with { Members = rest };
    }

    private GroupMember? Find(string userId) => Members.SingleOrDefault(member => member.UserId == userId);
}
