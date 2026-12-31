using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Text;

namespace DashStack.SocialChat.UnitTests;

public sealed class UserTextTests
{
    private const string England = "🏴\U000E0067\U000E0062\U000E0065\U000E006E\U000E0067\U000E007F";

    [Theory]
    [InlineData("O'Neil-Ющенко Jr.")]
    [InlineData("नमस्ते")]
    [InlineData("می\u200cخواهم")]
    [InlineData("👨\u200d👩\u200d👧 👍🏽 ❤\ufe0f 🇺🇦")]
    [InlineData(England)]
    [InlineData("Ⅷ")]
    [InlineData("e\u0301")]
    public void Real_text_is_accepted_everywhere(string text)
    {
        Assert.True(UserText.IsVisible(text));
        Assert.Null(UserText.CheckLine(text, 80));
        Assert.Null(UserText.CheckText(text, 80));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" \n\u00a0")]
    [InlineData("\u200b\u200d")]
    [InlineData("\u3164")]
    [InlineData("\u2800")]
    [InlineData("\u0301")]
    [InlineData("\ufe0f")]
    [InlineData("\u034f")]
    public void Text_that_looks_empty_is_not_visible(string? text)
    {
        Assert.False(UserText.IsVisible(text));
    }

    [Theory]
    [InlineData("a\0b")]
    [InlineData("a\u202eb")]
    [InlineData("a\u202ab")]
    [InlineData("a\u2066b")]
    [InlineData("a\u2069b")]
    [InlineData("a\ue000b")]
    [InlineData("a\U000E0062b")]
    [InlineData("🏴\U000E0062\U000E0062")]
    public void Characters_that_hide_or_turn_text_are_rejected_everywhere(string text)
    {
        Assert.Equal(FieldErrorReason.NotSupported, UserText.CheckLine(text, 80));
        Assert.Equal(FieldErrorReason.NotSupported, UserText.CheckText(text, 80));
    }

    [Theory]
    [InlineData("a\nb")]
    [InlineData("a\r\nb")]
    [InlineData("a\tb")]
    [InlineData("a\u2028b")]
    [InlineData("a\u2029b")]
    [InlineData("a\u200bb")]
    [InlineData("a\u00adb")]
    [InlineData("\ufeffab")]
    [InlineData("a\u200fb")]
    [InlineData("ab\u3164")]
    [InlineData("ab\u2800")]
    public void Line_breaks_and_invisible_characters_are_rejected_only_in_a_line(string text)
    {
        Assert.Equal(FieldErrorReason.NotSupported, UserText.CheckLine(text, 80));
        Assert.Null(UserText.CheckText(text, 80));
    }

    [Fact]
    public void Length_counts_code_points()
    {
        Assert.Null(UserText.CheckLine("😀😀", 2));
        Assert.Null(UserText.CheckText("😀😀", 2));
        Assert.Equal(FieldErrorReason.TooLong, UserText.CheckLine("😀😀", 1));
        Assert.Equal(FieldErrorReason.TooLong, UserText.CheckText("😀😀", 1));
    }
}
