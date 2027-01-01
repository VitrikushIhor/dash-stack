using System.ComponentModel;
using System.ComponentModel.DataAnnotations;
using DashStack.SocialChat.Application.Requests;
using DashStack.SocialChat.Domain.Requests;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Primitives;

namespace DashStack.SocialChat.Api.Requests;

// StringValues keeps repeated parameters apart, as in PartnerSearchRequest.
/// <summary>Which requests to list.</summary>
internal sealed record RequestListRequest
{
    [FromQuery(Name = "box"), Required, AllowedValues(RequestBoxCode.Incoming, RequestBoxCode.Outgoing)]
    [Description("incoming: requests that I received. outgoing: requests that I sent.")]
    public StringValues? Box { get; init; }

    [FromQuery(Name = "cursor")]
    [Description("nextCursor of the page before. It works only for the same person and the same box.")]
    public StringValues? Cursor { get; init; }

    public GetRequestsQuery ToQuery() => new(Box ?? [], Cursor ?? []);
}
