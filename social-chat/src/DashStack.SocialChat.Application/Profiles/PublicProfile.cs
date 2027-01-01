using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.Application.Profiles;

// Never add the time zone, the settings or the exact time of the last visit. Partner has activity as a range.
/// <summary>A profile as other people see it.</summary>
public sealed record PublicProfile(
    string UserId,
    string DisplayName,
    string? AvatarKey,
    string? About,
    [property: CodeOf(typeof(Languages))] IReadOnlyList<string> NativeLanguages,
    [property: CodeOf(typeof(Languages))] string LearningLanguage,
    CefrLevel LearningLevel,
    IReadOnlyList<Interest> Interests);
