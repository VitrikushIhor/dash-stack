using System.ComponentModel;
using System.ComponentModel.DataAnnotations;
using DashStack.SocialChat.Application.Partners;
using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Partners;
using DashStack.SocialChat.Domain.Profiles;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Primitives;

namespace DashStack.SocialChat.Api.Partners;

// StringValues keeps repeated parameters apart, so PartnerFilter.Create can name them. Every parameter accepts null, also
// a required one: otherwise the framework rejects the request without a field name. The attributes only describe the
// contract in the OpenAPI document.
/// <summary>Filters and place of a partner search.</summary>
internal sealed record PartnerSearchRequest
{
    [FromQuery(Name = "speakers"), AllowedValues(SpeakersCode.Native, SpeakersCode.All)]
    [Description("native, the default: people whose native language it is. all: also people who learn it.")]
    public StringValues? Speakers { get; init; }

    [FromQuery(Name = "language"), Required, CodeOf(typeof(Languages))]
    [Description("The language that the people speak or learn.")]
    public StringValues? Language { get; init; }

    [FromQuery(Name = "level"), CodeOf(typeof(CefrLevel))]
    [Description("Only people who learn the language at this level. Not with native speakers.")]
    public StringValues? Level { get; init; }

    [FromQuery(Name = "interest"), CodeOf(typeof(Interest))]
    [Description("Only people with this interest.")]
    public StringValues? Interest { get; init; }

    [FromQuery(Name = "cursor")]
    [Description("nextCursor of the page before. It works only for the same person and the same filters.")]
    public StringValues? Cursor { get; init; }

    public SearchPartnersQuery ToQuery() => new(
        new PartnerFilterDraft
        {
            Speakers = Speakers ?? [],
            Language = Language ?? [],
            Level = Level ?? [],
            Interest = Interest ?? [],
        },
        Cursor ?? []);
}
