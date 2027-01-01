using System.ComponentModel;
using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Conversations;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Primitives;

namespace DashStack.SocialChat.Api.Conversations;

// StringValues keeps repeated parameters apart, as in PartnerSearchRequest.
/// <summary>Which chats to list.</summary>
internal sealed record ConversationListRequest
{
    [FromQuery(Name = "kind"), CodeOf(typeof(ConversationKind))]
    [Description("Only chats of this kind. Without it, all of them.")]
    public StringValues? Kind { get; init; }

    [FromQuery(Name = "cursor")]
    [Description("nextCursor of the page before. It works only for the same person and the same kind.")]
    public StringValues? Cursor { get; init; }

    public GetConversationsQuery ToQuery() => new(Kind ?? [], Cursor ?? []);
}
