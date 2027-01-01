using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Domain.Profiles;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Application.Partners;

/// <summary>A person I can practise with.</summary>
/// <param name="Profile">What everyone sees.</param>
/// <param name="Activity">The last visit by calendar days in UTC: today, in the 6 days before, or earlier.</param>
/// <param name="IsMutualMatch">This person speaks the language I learn, and learns a language I speak.</param>
/// <param name="Request">The open request between us. Null also means that it expired or was cancelled.</param>
/// <param name="ConversationId">Our one to one chat. Always null in a search, which leaves these people out.</param>
/// <param name="NextRequestAt">
/// When I can send this person a request again: 30 days after my last one, whatever the answer was. Null when I do not have to
/// wait, while my request is open, and when we have a chat.
/// </param>
public sealed record Partner(
    PublicProfile Profile,
    ActivityRange Activity,
    bool IsMutualMatch,
    PartnerRequest? Request,
    Guid? ConversationId,
    DateTimeOffset? NextRequestAt)
{
    internal static Partner Create(StoredPartner partner, MyProfile mine, Contact contact, DateTimeOffset now) => new(
        partner.Profile,
        ActivityRanges.Of(partner.LastActiveAt, now),
        partner.Profile.NativeLanguages.Contains(mine.LearningLanguage) && mine.NativeLanguages.Contains(partner.Profile.LearningLanguage),
        contact.FindOpen(now) is { } request ? new PartnerRequest(request.Id, request.BoxOf(contact.MyId), request.SentAt, request.ExpiresAt) : null,
        contact.ConversationId,
        contact.FindNextRequestTime(now));
}

/// <summary>An open request between me and a partner.</summary>
/// <param name="Id">ID of the request, to answer or cancel it.</param>
/// <param name="Box">INCOMING when this person asked me, OUTGOING when I asked.</param>
/// <param name="SentAt">When it was sent.</param>
/// <param name="ExpiresAt">It can be accepted until this moment.</param>
public sealed record PartnerRequest(Guid Id, RequestBox Box, DateTimeOffset SentAt, DateTimeOffset ExpiresAt);
