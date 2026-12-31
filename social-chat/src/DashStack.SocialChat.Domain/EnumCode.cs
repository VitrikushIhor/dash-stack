using System.Collections.Frozen;
using System.Diagnostics.CodeAnalysis;
using System.Text.Json;

namespace DashStack.SocialChat.Domain;

/// <summary>The UPPER_SNAKE_CASE form of an enum value, the same in the API and in the database.</summary>
public static class EnumCode
{
    public static IReadOnlyList<string> All<TEnum>()
        where TEnum : struct, Enum => Lookup<TEnum>.Codes;

    public static string Of<TEnum>(TEnum value)
        where TEnum : struct, Enum => JsonNamingPolicy.SnakeCaseUpper.ConvertName(value.ToString());

    /// <summary>Accepts only an exact code. Enum.TryParse would also take a number, another case or a list.</summary>
    public static bool TryParse<TEnum>([NotNullWhen(true)] string? code, out TEnum value)
        where TEnum : struct, Enum
    {
        value = default;
        return code is not null && Lookup<TEnum>.Values.TryGetValue(code, out value);
    }

    /// <summary>For a code that was checked before. An unknown one is a bug.</summary>
    public static TEnum Parse<TEnum>(string? code)
        where TEnum : struct, Enum => TryParse<TEnum>(code, out var value)
            ? value
            : throw new ArgumentException($"Unknown {typeof(TEnum).Name}.", nameof(code));

    private static class Lookup<TEnum>
        where TEnum : struct, Enum
    {
        public static readonly IReadOnlyList<string> Codes = [.. Enum.GetValues<TEnum>().Select(Of)];

        public static readonly FrozenDictionary<string, TEnum> Values =
            Enum.GetValues<TEnum>().ToFrozenDictionary(Of, StringComparer.Ordinal);
    }
}
