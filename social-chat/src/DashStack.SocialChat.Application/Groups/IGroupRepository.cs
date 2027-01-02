using DashStack.SocialChat.Domain.Groups;

namespace DashStack.SocialChat.Application.Groups;

/// <summary>
/// Changes groups, their members and invites. Every change happens inside of a transaction and, for a group that exists,
/// after <see cref="LockGroupAsync"/>.
/// </summary>
public interface IGroupRepository
{
    Task<IGroupTransaction> BeginAsync(CancellationToken cancellationToken);

    /// <summary>
    /// Starts a transaction and waits until nobody else counts something for the limits of a day of this person: a new
    /// request, group or invite. Call <see cref="LockGroupAsync"/> only after it.
    /// </summary>
    Task<IGroupTransaction> BeginCountingAsync(string userId, CancellationToken cancellationToken);

    /// <summary>
    /// Waits until nobody else changes the group or adds a message, and reads it after that. Null when there is no such group,
    /// or when this person is not a member and was never invited; then it waits for nobody.
    /// </summary>
    Task<Group?> LockGroupAsync(Guid groupId, string userId, CancellationToken cancellationToken);

    /// <summary>How many of these people have a profile and a one to one chat with this person.</summary>
    Task<int> CountPartnersAsync(string userId, IReadOnlyCollection<string> otherIds, CancellationToken cancellationToken);

    /// <summary>
    /// When this person did their action number <paramref name="number"/>, counted from the newest one, also in a group that
    /// does not exist any more. Null when there are fewer.
    /// </summary>
    Task<DateTimeOffset?> FindActionTimeAsync(string userId, GroupAction action, int number, CancellationToken cancellationToken);

    Task<GroupInvite?> FindInviteAsync(Guid id, CancellationToken cancellationToken);

    /// <summary>People whose invite looks open to the owner, so also those who declined.</summary>
    Task<IReadOnlyList<string>> ListInvitedAsync(Guid groupId, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>Saves a new group with its first message and counts it.</summary>
    Task AddGroupAsync(Group group, CancellationToken cancellationToken);

    /// <summary>Saves and counts new invites of one group and one owner.</summary>
    Task AddInvitesAsync(IReadOnlyList<GroupInvite> invites, CancellationToken cancellationToken);

    /// <summary>Saves the state. Nothing else of an invite changes.</summary>
    Task UpdateInviteAsync(GroupInvite invite, CancellationToken cancellationToken);

    /// <summary>
    /// Makes the name, the members and the owner those of <paramref name="after"/> and adds its <see cref="Group.NewMessages"/>.
    /// A group without members is deleted with everything in it.
    /// </summary>
    Task SaveAsync(Group before, Group after, CancellationToken cancellationToken);
}

/// <summary>Disposing without a commit undoes the changes.</summary>
public interface IGroupTransaction : IAsyncDisposable
{
    Task CommitAsync(CancellationToken cancellationToken);
}
