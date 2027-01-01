namespace DashStack.SocialChat.Domain.Profiles;

/// <summary>What a person typed, before any check. <see cref="Profile.Create"/> turns it into a profile.</summary>
public sealed record ProfileDraft
{
    public string? DisplayName { get; init; }

    public string? AvatarKey { get; init; }

    public string? About { get; init; }

    public string? TimeZone { get; init; }

    public IReadOnlyList<string?>? NativeLanguages { get; init; }

    public string? LearningLanguage { get; init; }

    public string? LearningLevel { get; init; }

    public IReadOnlyList<string?>? Interests { get; init; }

    public bool? IsDiscoverable { get; init; }

    public bool? ShowsPresence { get; init; }
}
