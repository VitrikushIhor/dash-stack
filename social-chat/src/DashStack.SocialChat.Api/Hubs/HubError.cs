using DashStack.SocialChat.Api.Errors;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Api.Hubs;

/// <summary>An expected failure of a hub method. SignalR hides the text of exceptions, so it is a part of the answer.</summary>
/// <param name="Code">The same codes as in REST.</param>
/// <param name="Errors">Every wrong field, once each. Empty for every code but VALIDATION_FAILED.</param>
/// <param name="NextAttemptAt">When the same call works again, in UTC. Only for RATE_LIMITED.</param>
internal sealed record HubError(ErrorCode Code, IReadOnlyList<FieldErrorResponse> Errors, DateTimeOffset? NextAttemptAt)
{
    public static HubError Create(Failure failure) => new(failure.Code, failure.DescribeFields(), failure.RoundNextAttempt());
}
