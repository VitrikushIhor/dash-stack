using System.ComponentModel;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Groups;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Api.Errors;

// Only for the OpenAPI document. The framework writes the real body from ProblemDetails.
/// <summary>The body of every error.</summary>
internal sealed record ErrorResponse(
    string Type,
    string Title,
    int Status,
    ErrorCode Code,
    [property: Description(
        "Every wrong field, once each. Only for VALIDATION_FAILED. Empty when the request cannot be read, for example when the body is not JSON or a value has the wrong JSON type.")]
    IReadOnlyList<FieldErrorResponse>? Errors = null,
    [property: Description("Why the request or the invite is over: ACCEPTED, DECLINED, CANCELLED or EXPIRED. Only for NO_LONGER_ACTIVE.")]
    RequestStatus? State = null,
    [property: Description("INCOMING when the other person already asked me, OUTGOING when I asked them. Only for ALREADY_PENDING.")]
    RequestBox? Box = null,
    [property: Description("When the same call works again, in UTC. Only for RATE_LIMITED. The header Retry-After has the same as seconds from now.")]
    DateTimeOffset? NextAttemptAt = null,
    [property: Description("Which limit of a day is reached: CREATE for new groups, INVITE for invites. Only for RATE_LIMITED of groups, and not for the limit of a minute.")]
    GroupAction? LimitedAction = null,
    string? TraceId = null);

internal sealed record FieldErrorResponse(
    [property: Description("Property name in the request, such as displayName.")]
    string Field,
    FieldErrorReason Reason);
