using System.Text.RegularExpressions;

namespace DashStack.SocialChat.Domain.Profiles;

/// <summary>
/// An IANA time zone name as browsers send it: UTC or area and place, also an older name such as Europe/Kiev.
/// The system must have time zone data, otherwise only UTC is known.
/// </summary>
public static partial class TimeZoneName
{
    /// <summary>
    /// Works in .NET and in PostgreSQL. The list of areas leaves out other files of the time zone data, such as
    /// posix/Europe/Kyiv, which a browser does not know.
    /// </summary>
    public const string Pattern =
        "^(UTC|(Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Etc|Europe|Indian|Pacific)(/[A-Za-z0-9_+-]{1,40}){1,2})$";

    // The names must be equal, because some systems find a zone in any letter case.
    public static bool IsKnown(string name) =>
        !name.EndsWith('\n')
        && Format().IsMatch(name)
        && TimeZoneInfo.TryFindSystemTimeZoneById(name, out var zone)
        && zone.Id == name;

    [GeneratedRegex(Pattern, RegexOptions.CultureInvariant)]
    private static partial Regex Format();
}
