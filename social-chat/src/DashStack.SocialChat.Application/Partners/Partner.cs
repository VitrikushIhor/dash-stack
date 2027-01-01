using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.Application.Partners;

/// <summary>A person I can practise with.</summary>
/// <param name="Profile">What everyone sees.</param>
/// <param name="Activity">The last visit by calendar days in UTC: today, in the 6 days before, or earlier.</param>
/// <param name="IsMutualMatch">This person speaks the language I learn, and learns a language I speak.</param>
public sealed record Partner(PublicProfile Profile, ActivityRange Activity, bool IsMutualMatch)
{
    internal static Partner Create(StoredPartner partner, MyProfile mine, DateTimeOffset now) => new(
        partner.Profile,
        ActivityRanges.Of(partner.LastActiveAt, now),
        partner.Profile.NativeLanguages.Contains(mine.LearningLanguage) && mine.NativeLanguages.Contains(partner.Profile.LearningLanguage));
}
