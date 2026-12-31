using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.Application.Profiles;

/// <summary>My language profile, with the private settings.</summary>
public sealed record MyProfile(
    string DisplayName,
    string? AvatarKey,
    string? About,
    string? TimeZone,
    IReadOnlyList<string> NativeLanguages,
    string LearningLanguage,
    CefrLevel LearningLevel,
    IReadOnlyList<Interest> Interests,
    bool IsDiscoverable,
    bool ShowsPresence);
