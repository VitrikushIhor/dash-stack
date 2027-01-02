using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Domain.Groups;

/// <summary>A private group as it is while nobody else can change it.</summary>
/// <param name="Id">ID of the chat.</param>
/// <param name="Title">See <see cref="GroupTitle"/>.</param>
/// <param name="LastSeq">The place of the last message, or 0.</param>
/// <param name="LastMessageAt">When the last message was saved. Null when there is none.</param>
/// <param name="Members">The one who joined first is first. Empty only after the last one left.</param>
public sealed record Group(Guid Id, string Title, long LastSeq, DateTimeOffset? LastMessageAt, IReadOnlyList<GroupMember> Members)
{
    /// <summary>What the changes of this object say in the chat, the oldest first. They are saved together with the changes.</summary>
    public IReadOnlyList<SystemMessage> NewMessages { get; private init; } = [];

    public GroupMember? Owner => Members.SingleOrDefault(member => member.Role == MemberRole.Owner);

    public IEnumerable<string> MemberIds => Members.Select(member => member.UserId);

    public static Group Create(string ownerId, string title, DateTimeOffset now) =>
        new Group(Guid.CreateVersion7(now), title, LastSeq: 0, LastMessageAt: null, [new GroupMember(ownerId, MemberRole.Owner, JoinedSeq: 0, SavedTime.Of(now))])
            .Tell(SystemEvent.Created, ownerId, now);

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

    public Group Rename(string actorId, string title, DateTimeOffset now) =>
        (this with { Title = title }).Tell(SystemEvent.Renamed, actorId, now, title: title);

    /// <summary>The group with one more member, who sees the messages from now on. The first one is about joining.</summary>
    public Group Join(string userId, DateTimeOffset now)
    {
        // The clock of another instance can be ahead. Who joined later must have a later time, because it decides who
        // becomes the owner.
        var afterLast = Members[^1].JoinedAt.AddMicroseconds(1);
        var joinedAt = SavedTime.Of(now) is var time && time > afterLast ? time : afterLast;
        return (this with { Members = [.. Members, new GroupMember(userId, MemberRole.Member, LastSeq, joinedAt)] })
            .Tell(SystemEvent.Joined, userId, now);
    }

    /// <summary>
    /// The group without a member. When it was the owner, the one who has been here longest becomes the owner. The chat says first
    /// who left and then who the owner is. An empty group says nothing, because it is deleted.
    /// </summary>
    public Group Remove(string actorId, string userId, DateTimeOffset now)
    {
        var after = this with { Members = [.. Members.Where(member => member.UserId != userId)] };
        if (after.Members is [])
        {
            return after;
        }

        after = actorId == userId
            ? after.Tell(SystemEvent.Left, userId, now)
            : after.Tell(SystemEvent.Removed, actorId, now, subjectId: userId);
        if (after.Owner is not null)
        {
            return after;
        }

        var owner = after.Members[0] with { Role = MemberRole.Owner };
        return (after with { Members = [owner, .. after.Members.Skip(1)] }).Tell(SystemEvent.OwnerChanged, userId, now, subjectId: owner.UserId);
    }

    private Group Tell(SystemEvent what, string actorId, DateTimeOffset now, string? subjectId = null, string? title = null)
    {
        var message = new SystemMessage(Guid.CreateVersion7(now), LastSeq + 1, what, actorId, SavedTime.NotBefore(LastMessageAt, now))
        {
            SubjectId = subjectId,
            Title = title,
        };
        return this with { LastSeq = message.Seq, LastMessageAt = message.CreatedAt, NewMessages = [.. NewMessages, message] };
    }

    private GroupMember? Find(string userId) => Members.SingleOrDefault(member => member.UserId == userId);
}
