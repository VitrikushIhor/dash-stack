using System.Globalization;
using System.Text;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Domain.Text;

/// <summary>Rules for text that a person writes and other people see.</summary>
public static class UserText
{
    // England, Scotland and Wales are a black flag and hidden tag characters. Tags anywhere else are hidden text.
    private static readonly string[] TagFlags = [TagFlag("gbeng"), TagFlag("gbsct"), TagFlag("gbwls")];

    /// <summary>Counts Unicode code points, like char_length in PostgreSQL and maxLength in OpenAPI.</summary>
    public static int Length(string text) => text.EnumerateRunes().Count();

    /// <summary>False for text that looks empty, such as only spaces, zero-width characters or a lone accent.</summary>
    public static bool IsVisible(string? text) => text is not null && text.EnumerateRunes().Any(IsVisible);

    /// <summary>
    /// For a name or a title. It must not turn the text around it, take a second line or hide characters that make it look
    /// like another name. The two joiners stay, because emoji and some scripts, such as Persian, need them.
    /// </summary>
    public static FieldErrorReason? CheckLine(string text, int maxLength) => Check(text, maxLength, IsForbiddenInLine);

    /// <summary>For longer text. Line breaks are fine; characters that change the direction of the text are not.</summary>
    public static FieldErrorReason? CheckText(string text, int maxLength) => Check(text, maxLength, IsForbiddenInText);

    private static FieldErrorReason? Check(string text, int maxLength, Func<Rune, bool> isForbidden)
    {
        if (Length(text) > maxLength)
        {
            return FieldErrorReason.TooLong;
        }

        var withoutFlags = TagFlags.Aggregate(text, (rest, flag) => rest.Replace(flag, " ", StringComparison.Ordinal));
        return withoutFlags.EnumerateRunes().Any(isForbidden) ? FieldErrorReason.NotSupported : null;
    }

    private static bool IsForbiddenInLine(Rune rune) => IsBlankFiller(rune) || Rune.GetUnicodeCategory(rune) switch
    {
        UnicodeCategory.Control or UnicodeCategory.LineSeparator or UnicodeCategory.ParagraphSeparator => true,
        UnicodeCategory.PrivateUse => true,
        UnicodeCategory.Format => rune.Value is not (0x200C or 0x200D),
        _ => false,
    };

    // Other invisible characters, such as a soft hyphen, come with copied text and do no harm here.
    private static bool IsForbiddenInText(Rune rune) =>
        (Rune.IsControl(rune) && rune.Value is not ('\n' or '\r' or '\t'))
        || rune.Value is (>= 0x202A and <= 0x202E) or (>= 0x2066 and <= 0x2069) or (>= 0xE0000 and <= 0xE007F)
        || Rune.GetUnicodeCategory(rune) == UnicodeCategory.PrivateUse;

    private static bool IsVisible(Rune rune) =>
        !Rune.IsWhiteSpace(rune)
        && !IsBlankFiller(rune)
        && Rune.GetUnicodeCategory(rune) is not (UnicodeCategory.Control or UnicodeCategory.Format or UnicodeCategory.PrivateUse
            or UnicodeCategory.NonSpacingMark or UnicodeCategory.SpacingCombiningMark or UnicodeCategory.EnclosingMark);

    // Unicode calls these a mark, letters and a symbol, but they have no shape: the grapheme joiner, the Hangul fillers and
    // the empty Braille pattern.
    private static bool IsBlankFiller(Rune rune) => rune.Value is 0x034F or 0x115F or 0x1160 or 0x3164 or 0xFFA0 or 0x2800;

    private static string TagFlag(string region) =>
        $"\U0001F3F4{string.Concat(region.Select(letter => new Rune(0xE0000 + letter).ToString()))}\U000E007F";
}
