using System.Globalization;
using System.Text;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Domain.Profiles;

/// <summary>The language profile of a person. Exists only when it follows every rule.</summary>
public sealed record Profile
{
    /// <summary>Room for the first and last name of an account, 30 characters each.</summary>
    public const int MaxDisplayNameLength = 80;

    public const int MaxAboutLength = 300;
    public const int MaxNativeLanguages = 3;
    public const int MaxInterests = 8;

    private Profile()
    {
    }

    public required string UserId { get; init; }

    public required string DisplayName { get; init; }

    public required string? AvatarKey { get; init; }

    public required string? About { get; init; }

    public required string? TimeZone { get; init; }

    public required IReadOnlyList<string> NativeLanguages { get; init; }

    public required string LearningLanguage { get; init; }

    public required CefrLevel LearningLevel { get; init; }

    public required IReadOnlyList<Interest> Interests { get; init; }

    public required bool IsDiscoverable { get; init; }

    public required bool ShowsPresence { get; init; }

    /// <summary>Checks every field, so the form can show all errors at once.</summary>
    public static Result<Profile> Create(string userId, ProfileDraft draft)
    {
        var errors = new List<FieldError>();
        var displayName = draft.DisplayName?.Trim() ?? "";
        var avatarKey = NullIfBlank(draft.AvatarKey);
        var about = NullIfBlank(draft.About);
        var timeZone = NullIfBlank(draft.TimeZone);
        var nativeLanguages = draft.NativeLanguages ?? [];
        var interests = draft.Interests ?? [];

        Check(nameof(draft.DisplayName), CheckDisplayName(displayName));
        Check(nameof(draft.AvatarKey), avatarKey is null || Profiles.AvatarKey.IsValid(avatarKey) ? null : FieldErrorReason.NotSupported);
        Check(nameof(draft.About), about is null ? null : CheckAbout(about));
        Check(nameof(draft.TimeZone), timeZone is null || TimeZoneName.IsKnown(timeZone) ? null : FieldErrorReason.NotSupported);
        Check(nameof(draft.NativeLanguages), nativeLanguages is [] ? FieldErrorReason.Required : CheckList(nativeLanguages, MaxNativeLanguages, Languages.Contains));
        Check(nameof(draft.LearningLanguage), CheckLearningLanguage(draft.LearningLanguage, nativeLanguages));
        Check(nameof(draft.LearningLevel), CheckLearningLevel(draft.LearningLevel, out var learningLevel));
        Check(nameof(draft.Interests), CheckList(interests, MaxInterests, code => EnumCode.TryParse<Interest>(code, out _)));
        // Not a default: a missing value must never make a hidden person visible.
        Check(nameof(draft.IsDiscoverable), draft.IsDiscoverable is null ? FieldErrorReason.Required : null);
        Check(nameof(draft.ShowsPresence), draft.ShowsPresence is null ? FieldErrorReason.Required : null);

        if (errors is not [])
        {
            return new Failure(ErrorCode.ValidationFailed, errors);
        }

        return new Profile
        {
            UserId = userId,
            DisplayName = displayName,
            AvatarKey = avatarKey,
            About = about,
            TimeZone = timeZone,
            NativeLanguages = [.. nativeLanguages.OfType<string>()],
            LearningLanguage = draft.LearningLanguage!,
            LearningLevel = learningLevel,
            Interests = [.. interests.Select(EnumCode.Parse<Interest>)],
            IsDiscoverable = draft.IsDiscoverable!.Value,
            ShowsPresence = draft.ShowsPresence!.Value,
        };

        void Check(string field, FieldErrorReason? reason)
        {
            if (reason is not null)
            {
                errors.Add(new FieldError(field, reason.Value));
            }
        }
    }

    private static FieldErrorReason? CheckDisplayName(string name)
    {
        if (!name.EnumerateRunes().Any(IsVisible))
        {
            return FieldErrorReason.Required;
        }

        return CheckText(name, MaxDisplayNameLength, isForbidden: char.IsControl);
    }

    private static FieldErrorReason? CheckAbout(string about) =>
        CheckText(about, MaxAboutLength, isForbidden: character => char.IsControl(character) && character is not ('\n' or '\r' or '\t'));

    // Counts Unicode characters, like char_length in PostgreSQL and maxLength in OpenAPI. string.Length counts most
    // emoji twice.
    private static FieldErrorReason? CheckText(string text, int maxLength, Func<char, bool> isForbidden)
    {
        if (text.EnumerateRunes().Count() > maxLength)
        {
            return FieldErrorReason.TooLong;
        }

        return text.Any(isForbidden) ? FieldErrorReason.NotSupported : null;
    }

    private static FieldErrorReason? CheckLearningLanguage(string? language, IReadOnlyList<string?> nativeLanguages)
    {
        if (string.IsNullOrWhiteSpace(language))
        {
            return FieldErrorReason.Required;
        }

        if (!Languages.Contains(language))
        {
            return FieldErrorReason.NotSupported;
        }

        return nativeLanguages.Contains(language) ? FieldErrorReason.SameAsNative : null;
    }

    private static FieldErrorReason? CheckLearningLevel(string? code, out CefrLevel level)
    {
        if (EnumCode.TryParse(code, out level))
        {
            return null;
        }

        return string.IsNullOrWhiteSpace(code) ? FieldErrorReason.Required : FieldErrorReason.NotSupported;
    }

    private static FieldErrorReason? CheckList(IReadOnlyList<string?> codes, int maxCount, Func<string?, bool> isKnown)
    {
        if (codes.Count > maxCount)
        {
            return FieldErrorReason.TooMany;
        }

        if (!codes.All(isKnown))
        {
            return FieldErrorReason.NotSupported;
        }

        return codes.Distinct().Count() < codes.Count ? FieldErrorReason.Duplicate : null;
    }

    private static string? NullIfBlank(string? text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();

    // A name of only zero-width characters would look empty.
    private static bool IsVisible(Rune rune) =>
        !Rune.IsWhiteSpace(rune) && Rune.GetUnicodeCategory(rune) is not (UnicodeCategory.Control or UnicodeCategory.Format);
}
