using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.Application.Profiles;

/// <summary>My language profile, with the private settings.</summary>
public sealed record MyProfile(
    string DisplayName,
    string? AvatarKey,
    string? About,
    string? TimeZone,
    [property: CodeOf(typeof(Languages))] IReadOnlyList<string> NativeLanguages,
    [property: CodeOf(typeof(Languages))] string LearningLanguage,
    CefrLevel LearningLevel,
    IReadOnlyList<Interest> Interests,
    bool IsDiscoverable,
    bool ShowsPresence)
{
    /// <summary>The part that other people see.</summary>
    internal PublicProfile ToPublic(string userId) =>
        new(userId, DisplayName, AvatarKey, About, NativeLanguages, LearningLanguage, LearningLevel, Interests);
}
