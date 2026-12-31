namespace DashStack.SocialChat.Api;

internal static class CommandLine
{
    public const string MigrateCommand = "migrate";

    /// <summary>
    /// Accepts nothing, host options such as <c>--urls=...</c>, or only the migrate command. Anything else is
    /// an error, so a mistyped migration never starts the service instead.
    /// </summary>
    public static bool TryParse(string[] args, out bool isMigration)
    {
        isMigration = args is [MigrateCommand];
        return isMigration || args is [] || args[0].StartsWith("--", StringComparison.Ordinal);
    }
}
