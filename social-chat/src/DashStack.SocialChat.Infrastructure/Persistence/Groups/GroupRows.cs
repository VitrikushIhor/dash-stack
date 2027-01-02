using DashStack.SocialChat.Domain.Groups;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Infrastructure.Persistence.Groups;

internal sealed class GroupInviteRow
{
    public required Guid Id { get; init; }

    public required Guid ConversationId { get; init; }

    public required string InviterId { get; init; }

    public required string InviteeId { get; init; }

    public required RequestStatus Status { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }

    public required DateTimeOffset ExpiresAt { get; init; }
}

/// <summary>
/// Something that a limit of a day counts. It does not name the group: the invites disappear with their group, and then
/// deleting it would give new attempts.
/// </summary>
internal sealed class GroupActionRow
{
    public required Guid Id { get; init; }

    public required string UserId { get; init; }

    public required GroupAction Action { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }
}
