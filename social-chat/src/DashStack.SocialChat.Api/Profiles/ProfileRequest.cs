using System.ComponentModel;
using System.ComponentModel.DataAnnotations;
using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.Api.Profiles;

// Every property accepts null and any text, so Profile.Create can name each wrong field. The attributes check nothing:
// they only describe the contract in the OpenAPI document.
/// <summary>The whole language profile.</summary>
internal sealed record ProfileRequest
{
    [Required, MinLength(1), MaxLength(Profile.MaxDisplayNameLength)]
    [Description("Spaces around it are removed. The length is in Unicode characters.")]
    public string? DisplayName { get; init; }

    [RegularExpression(Domain.Profiles.AvatarKey.Pattern)]
    [Description("Storage key of an image uploaded to core-api. An address is not accepted.")]
    public string? AvatarKey { get; init; }

    [MaxLength(Profile.MaxAboutLength)]
    [Description("Spaces around it are removed. The length is in Unicode characters.")]
    public string? About { get; init; }

    [Description("IANA name, such as Europe/Kyiv.")]
    public string? TimeZone { get; init; }

    [Required, MinLength(1), MaxLength(Profile.MaxNativeLanguages), CodeOf(typeof(Languages))]
    [Description("Without duplicates, the main one first.")]
    public IReadOnlyList<string?>? NativeLanguages { get; init; }

    [Required, CodeOf(typeof(Languages))]
    public string? LearningLanguage { get; init; }

    [Required, CodeOf(typeof(CefrLevel))]
    public string? LearningLevel { get; init; }

    [MaxLength(Profile.MaxInterests), CodeOf(typeof(Interest))]
    [Description("Without duplicates.")]
    public IReadOnlyList<string?>? Interests { get; init; }

    [Required]
    [Description("Show me in partner search. Existing chats work either way.")]
    public bool? IsDiscoverable { get; init; }

    [Required]
    [Description("Show when I am online to people I chat with.")]
    public bool? ShowsPresence { get; init; }

    public ProfileDraft ToDraft() => new()
    {
        DisplayName = DisplayName,
        AvatarKey = AvatarKey,
        About = About,
        TimeZone = TimeZone,
        NativeLanguages = NativeLanguages,
        LearningLanguage = LearningLanguage,
        LearningLevel = LearningLevel,
        Interests = Interests,
        IsDiscoverable = IsDiscoverable,
        ShowsPresence = ShowsPresence,
    };
}
