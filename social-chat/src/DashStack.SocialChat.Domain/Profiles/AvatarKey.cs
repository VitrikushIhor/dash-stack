using System.Text.RegularExpressions;

namespace DashStack.SocialChat.Domain.Profiles;

/// <summary>
/// The storage key of a public image in core-api, such as <c>images/123.webp</c>. Never an address: the browsers of
/// other people load the avatar, so an address would let its owner see who looks at the profile.
/// </summary>
public static partial class AvatarKey
{
    /// <summary>Works in .NET and in PostgreSQL.</summary>
    public const string Pattern = "^(images|avatars)/[A-Za-z0-9_-]{1,100}[.][a-z0-9]{1,10}$";

    // "$" of .NET also matches before a line break at the end.
    public static bool IsValid(string key) => !key.EndsWith('\n') && Format().IsMatch(key);

    [GeneratedRegex(Pattern, RegexOptions.CultureInvariant)]
    private static partial Regex Format();
}
