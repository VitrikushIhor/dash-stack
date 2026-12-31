using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.Infrastructure.Persistence.Profiles;

internal sealed class ProfileRow
{
    public required string UserId { get; init; }

    public required string DisplayName { get; init; }

    public string? AvatarKey { get; init; }

    public string? About { get; init; }

    public string? TimeZone { get; init; }

    public bool IsDiscoverable { get; init; }

    public bool ShowsPresence { get; init; }

    public DateTimeOffset LastActiveAt { get; init; }

    public List<ProfileLanguageRow> Languages { get; } = [];

    public List<ProfileInterestRow> Interests { get; } = [];
}

internal sealed class ProfileLanguageRow
{
    public required string UserId { get; init; }

    public required string Language { get; init; }

    public required LanguageKind Kind { get; init; }

    /// <summary>Place in the list of its kind, from 1. It keeps the order and limits the number of languages.</summary>
    public required int Position { get; init; }

    public CefrLevel? Level { get; init; }
}

internal sealed class ProfileInterestRow
{
    public required string UserId { get; init; }

    public required Interest Interest { get; init; }

    /// <summary>Place in the list, from 1. It keeps the order and limits the number of interests.</summary>
    public required int Position { get; init; }
}

internal enum LanguageKind
{
    Native,
    Learning,
}
