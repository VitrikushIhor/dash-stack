using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.Application.Profiles;

/// <summary>
/// A profile as other people see it. Never add the time zone, the settings or the exact time of the last visit;
/// CH-B4 adds activity only as a range.
/// </summary>
public sealed record PublicProfile(
    string UserId,
    string DisplayName,
    string? AvatarKey,
    string? About,
    IReadOnlyList<string> NativeLanguages,
    string LearningLanguage,
    CefrLevel LearningLevel,
    IReadOnlyList<Interest> Interests);
