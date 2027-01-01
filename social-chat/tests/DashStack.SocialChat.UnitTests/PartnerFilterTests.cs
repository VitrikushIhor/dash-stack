using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Partners;
using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.UnitTests;

public sealed class PartnerFilterTests
{
    [Fact]
    public void All_filters_are_read()
    {
        var result = PartnerFilter.Create(new() { Speakers = ["all"], Language = ["en"], Level = ["B1"], Interest = ["TRAVEL"] });

        Assert.Equal(new PartnerFilter(Speakers.All, "en", CefrLevel.B1, Interest.Travel), result.Value);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" ")]
    public void Only_the_language_is_required_and_native_speakers_are_the_default(string? empty)
    {
        var result = PartnerFilter.Create(new() { Speakers = [empty], Language = ["en"], Level = [empty], Interest = [empty] });

        Assert.Equal(new PartnerFilter(Speakers.Native, "en", null, null), result.Value);
        Assert.Equal(result.Value, PartnerFilter.Create(new() { Language = ["en"] }).Value);
    }

    [Theory]
    [InlineData("native")]
    [InlineData(null)]
    public void Native_speakers_have_no_level(string? speakers)
    {
        AssertErrors(
            new() { Speakers = [speakers], Language = ["en"], Level = ["B1"] },
            new FieldError("Level", FieldErrorReason.NotSupported));
    }

    [Theory]
    [InlineData("NATIVE", "EN", "b1", "travel")]
    [InlineData("0", "english", "1", "1")]
    [InlineData("native,all", "en,de", "A1,A2", "TRAVEL,ART")]
    public void Unknown_codes_are_named_once_each(string speakers, string language, string level, string interest)
    {
        AssertErrors(
            new() { Speakers = [speakers], Language = [language], Level = [level], Interest = [interest] },
            new FieldError("Speakers", FieldErrorReason.NotSupported),
            new FieldError("Language", FieldErrorReason.NotSupported),
            new FieldError("Level", FieldErrorReason.NotSupported),
            new FieldError("Interest", FieldErrorReason.NotSupported));
    }

    [Fact]
    public void Repeated_parameters_are_named_once_each()
    {
        AssertErrors(
            new() { Speakers = ["all", "all"], Language = ["en", ""], Level = ["B1", "B1"], Interest = ["ART", "BOOKS"] },
            new FieldError("Speakers", FieldErrorReason.TooMany),
            new FieldError("Language", FieldErrorReason.TooMany),
            new FieldError("Level", FieldErrorReason.TooMany),
            new FieldError("Interest", FieldErrorReason.TooMany));
    }

    [Fact]
    public void Missing_language_is_required()
    {
        AssertErrors(new(), new FieldError("Language", FieldErrorReason.Required));
    }

    [Fact]
    public void Wrong_speakers_say_nothing_about_a_correct_level()
    {
        AssertErrors(
            new() { Speakers = ["some"], Language = ["en"], Level = ["B1"] },
            new FieldError("Speakers", FieldErrorReason.NotSupported));
    }

    private static void AssertErrors(PartnerFilterDraft draft, params FieldError[] expected)
    {
        var failure = PartnerFilter.Create(draft).Failure;

        Assert.Equal(ErrorCode.ValidationFailed, failure?.Code);
        Assert.Equal(expected, failure!.Fields);
    }
}
