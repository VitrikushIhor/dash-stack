using DashStack.SocialChat.Domain.Groups;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Domain.Errors;

/// <summary>An expected failure.</summary>
/// <param name="Code">What the client reacts to.</param>
/// <param name="Fields">Every wrong field; only for <see cref="ErrorCode.ValidationFailed"/>.</param>
public sealed record Failure(ErrorCode Code, IReadOnlyList<FieldError> Fields)
{
    public Failure(ErrorCode code)
        : this(code, [])
    {
    }

    /// <summary>The final state of the request or the invite; only for <see cref="ErrorCode.NoLongerActive"/>.</summary>
    public RequestStatus? Status { get; init; }

    /// <summary>Who sent the open request; only for <see cref="ErrorCode.AlreadyPending"/>.</summary>
    public RequestBox? Box { get; init; }

    /// <summary>When the same call works again; only for <see cref="ErrorCode.RateLimited"/>.</summary>
    public DateTimeOffset? NextAttemptAt { get; init; }

    /// <summary>Which limit of a day is reached; only for <see cref="ErrorCode.RateLimited"/> of groups and invites.</summary>
    public GroupAction? LimitedAction { get; init; }
}
