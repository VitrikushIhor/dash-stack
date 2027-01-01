using System.ComponentModel;
using DashStack.SocialChat.Api.OpenApi;
using DashStack.SocialChat.Application.Conversations;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Primitives;

namespace DashStack.SocialChat.Api.Conversations;

// StringValues keeps repeated parameters apart, as in PartnerSearchRequest.
/// <summary>Which part of the history to read.</summary>
internal sealed record MessageListRequest
{
    [FromQuery(Name = "beforeSeq"), WholeNumber(0)]
    [Description("The messages just before this one. Not together with afterSeq.")]
    public StringValues? BeforeSeq { get; init; }

    [FromQuery(Name = "afterSeq"), WholeNumber(0)]
    [Description("The messages just after this one. 0 is the start of the chat. Not together with beforeSeq.")]
    public StringValues? AfterSeq { get; init; }

    public GetMessagesQuery ToQuery() => new(BeforeSeq ?? [], AfterSeq ?? []);
}
