using System.Text;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.UnitTests;

public sealed class ProfileTests
{
    private static readonly ProfileDraft Valid = new()
    {
        DisplayName = "Olena",
        NativeLanguages = ["uk"],
        LearningLanguage = "en",
        LearningLevel = "B1",
        IsDiscoverable = true,
        ShowsPresence = false,
    };

    [Fact]
    public void Profile_needs_only_the_required_fields()
    {
        var profile = Create(Valid);

        Assert.Equal("user-1", profile.UserId);
        Assert.Equal("Olena", profile.DisplayName);
        Assert.Equal(["uk"], profile.NativeLanguages);
        Assert.Equal("en", profile.LearningLanguage);
        Assert.Equal(CefrLevel.B1, profile.LearningLevel);
        Assert.True(profile.IsDiscoverable);
        Assert.False(profile.ShowsPresence);
        Assert.Null(profile.AvatarKey);
        Assert.Null(profile.About);
        Assert.Null(profile.TimeZone);
        Assert.Empty(profile.Interests);
    }

    [Fact]
    public void Text_is_trimmed_and_blank_optional_text_is_empty()
    {
        var profile = Create(Valid with { DisplayName = " \u00a0Olena K \n", About = "\n Hi\nthere ", TimeZone = " ", AvatarKey = "" });

        Assert.Equal("Olena K", profile.DisplayName);
        Assert.Equal("Hi\nthere", profile.About);
        Assert.Null(profile.TimeZone);
        Assert.Null(profile.AvatarKey);
        Assert.Null(Create(Valid with { About = "\u200b \n" }).About);
    }

    [Fact]
    public void Lists_keep_their_order()
    {
        var profile = Create(Valid with { NativeLanguages = ["uk", "pl", "de"], Interests = ["TRAVEL", "BOOKS"] });

        Assert.Equal(["uk", "pl", "de"], profile.NativeLanguages);
        Assert.Equal([Interest.Travel, Interest.Books], profile.Interests);
    }

    [Fact]
    public void Empty_draft_names_every_required_field()
    {
        string[] required =
        [
            nameof(ProfileDraft.DisplayName),
            nameof(ProfileDraft.NativeLanguages),
            nameof(ProfileDraft.LearningLanguage),
            nameof(ProfileDraft.LearningLevel),
            nameof(ProfileDraft.IsDiscoverable),
            nameof(ProfileDraft.ShowsPresence),
        ];

        Assert.Equal(required.Select(field => new FieldError(field, FieldErrorReason.Required)), Errors(new ProfileDraft()));
    }

    [Theory]
    [InlineData("", FieldErrorReason.Required)]
    [InlineData(" \t ", FieldErrorReason.Required)]
    [InlineData("\u200b\u200d", FieldErrorReason.Required)]
    [InlineData("Ole\nna", FieldErrorReason.NotSupported)]
    [InlineData("Olena\u202eadmin", FieldErrorReason.NotSupported)]
    public void Name_must_be_visible_text_on_one_line(string name, FieldErrorReason reason)
    {
        AssertError(Valid with { DisplayName = name }, nameof(ProfileDraft.DisplayName), reason);
    }

    [Theory]
    [InlineData("a")]
    [InlineData("ї")]
    [InlineData("😀")]
    public void Lengths_count_characters_and_not_utf16_units(string character)
    {
        var longestName = Repeat(character, 80);
        var longestAbout = Repeat(character, 300);

        var profile = Create(Valid with { DisplayName = $" {longestName} ", About = $" {longestAbout} " });

        Assert.Equal(longestName, profile.DisplayName);
        Assert.Equal(longestAbout, profile.About);
        AssertError(Valid with { DisplayName = longestName + character }, nameof(ProfileDraft.DisplayName), FieldErrorReason.TooLong);
        AssertError(Valid with { About = longestAbout + character }, nameof(ProfileDraft.About), FieldErrorReason.TooLong);
    }

    [Fact]
    public void About_cannot_turn_the_text_around()
    {
        AssertError(Valid with { About = "a\u202eb" }, nameof(ProfileDraft.About), FieldErrorReason.NotSupported);
    }

    [Theory]
    [InlineData(FieldErrorReason.Required)]
    [InlineData(FieldErrorReason.TooMany, "uk", "pl", "de", "fr")]
    [InlineData(FieldErrorReason.Duplicate, "uk", "uk")]
    [InlineData(FieldErrorReason.NotSupported, "xx")]
    [InlineData(FieldErrorReason.NotSupported, "UK")]
    [InlineData(FieldErrorReason.NotSupported, "uk", null)]
    public void Native_languages_are_one_to_three_known_codes(FieldErrorReason reason, params string?[] languages)
    {
        AssertError(Valid with { NativeLanguages = languages }, nameof(ProfileDraft.NativeLanguages), reason);
    }

    [Theory]
    [InlineData(" ", FieldErrorReason.Required)]
    [InlineData("xx", FieldErrorReason.NotSupported)]
    [InlineData("pl", FieldErrorReason.SameAsNative)]
    public void Learned_language_is_a_known_code_that_is_not_native(string language, FieldErrorReason reason)
    {
        AssertError(
            Valid with { NativeLanguages = ["uk", "pl"], LearningLanguage = language },
            nameof(ProfileDraft.LearningLanguage),
            reason);
    }

    [Theory]
    [InlineData("", FieldErrorReason.Required)]
    [InlineData("b1", FieldErrorReason.NotSupported)]
    [InlineData("0", FieldErrorReason.NotSupported)]
    [InlineData("C3", FieldErrorReason.NotSupported)]
    public void Level_is_an_exact_cefr_code(string level, FieldErrorReason reason)
    {
        AssertError(Valid with { LearningLevel = level }, nameof(ProfileDraft.LearningLevel), reason);
    }

    [Fact]
    public void Interests_are_up_to_eight()
    {
        string[] nine = ["ANIMALS", "ART", "BOOKS", "COOKING", "CULTURE", "FAMILY", "FASHION", "FILMS", "GAMES"];

        Assert.Equal(8, Create(Valid with { Interests = nine[..8] }).Interests.Count);
        AssertError(Valid with { Interests = nine }, nameof(ProfileDraft.Interests), FieldErrorReason.TooMany);
    }

    [Theory]
    [InlineData(FieldErrorReason.Duplicate, "ART", "ART")]
    [InlineData(FieldErrorReason.NotSupported, "SLEEPING")]
    [InlineData(FieldErrorReason.NotSupported, "1")]
    public void Interests_come_from_the_list_without_duplicates(FieldErrorReason reason, params string[] interests)
    {
        AssertError(Valid with { Interests = interests }, nameof(ProfileDraft.Interests), reason);
    }

    [Theory]
    [InlineData("images/550e8400-e29b-41d4-a716-446655440000.webp")]
    [InlineData("avatars/123.webp")]
    public void Avatar_is_a_storage_key(string key)
    {
        Assert.Equal(key, Create(Valid with { AvatarKey = key }).AvatarKey);
    }

    [Theory]
    [InlineData("https://evil.example/a.png")]
    [InlineData("//evil.example/a.png")]
    [InlineData("images/../../a.png")]
    [InlineData("images/a.png?x=1")]
    [InlineData("files/private.pdf")]
    [InlineData("x https://evil.example/images/a.png")]
    public void Avatar_cannot_be_an_address_or_another_file(string key)
    {
        AssertError(Valid with { AvatarKey = key }, nameof(ProfileDraft.AvatarKey), FieldErrorReason.NotSupported);
    }

    [Theory]
    [InlineData("UTC")]
    [InlineData("Europe/Kyiv")]
    [InlineData("America/Argentina/Buenos_Aires")]
    public void Time_zone_is_an_iana_name(string timeZone)
    {
        Assert.Equal(timeZone, Create(Valid with { TimeZone = timeZone }).TimeZone);
    }

    [Fact]
    public void Older_time_zone_name_that_browsers_still_send_is_accepted()
    {
        Assert.SkipUnless(File.Exists("/usr/share/zoneinfo/Europe/Kiev"), "The system has no older names, for example Ubuntu without tzdata-legacy.");

        Assert.Equal("Europe/Kiev", Create(Valid with { TimeZone = "Europe/Kiev" }).TimeZone);
    }

    [Theory]
    [InlineData("Europe/Atlantis")]
    [InlineData("europe/kyiv")]
    [InlineData("FLE Standard Time")]
    [InlineData("posix/Europe/Kyiv")]
    [InlineData("../../etc/passwd")]
    [InlineData("+02:00")]
    public void Unknown_time_zone_is_rejected(string timeZone)
    {
        AssertError(Valid with { TimeZone = timeZone }, nameof(ProfileDraft.TimeZone), FieldErrorReason.NotSupported);
    }

    [Fact]
    public void Lists_have_the_agreed_values()
    {
        Assert.Equal(20, Enum.GetValues<Interest>().Length);
        Assert.Equal(183, Languages.All.Distinct().Count());
        Assert.All(Languages.All, code => Assert.Matches("^[a-z]{2}$", code));
    }

    [Fact]
    public void Public_profile_has_no_private_fields()
    {
        string[] allowed =
        [
            nameof(PublicProfile.UserId),
            nameof(PublicProfile.DisplayName),
            nameof(PublicProfile.AvatarKey),
            nameof(PublicProfile.About),
            nameof(PublicProfile.NativeLanguages),
            nameof(PublicProfile.LearningLanguage),
            nameof(PublicProfile.LearningLevel),
            nameof(PublicProfile.Interests),
        ];

        Assert.Equal(allowed, typeof(PublicProfile).GetProperties().Select(property => property.Name));
    }

    private static Profile Create(ProfileDraft draft)
    {
        var result = Profile.Create("user-1", draft);
        Assert.True(result.IsSuccess, string.Join(", ", result.Failure?.Fields ?? []));
        return result.Value;
    }

    private static IReadOnlyList<FieldError> Errors(ProfileDraft draft)
    {
        var failure = Profile.Create("user-1", draft).Failure;
        Assert.Equal(ErrorCode.ValidationFailed, failure?.Code);
        return failure!.Fields;
    }

    private static void AssertError(ProfileDraft draft, string field, FieldErrorReason reason) =>
        Assert.Equal([new FieldError(field, reason)], Errors(draft));

    private static string Repeat(string text, int count) => new StringBuilder().Insert(0, text, count).ToString();
}
