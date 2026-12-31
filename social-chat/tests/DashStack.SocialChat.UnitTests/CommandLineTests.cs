using DashStack.SocialChat.Api;

namespace DashStack.SocialChat.UnitTests;

public sealed class CommandLineTests
{
    [Theory]
    [InlineData(false)]
    [InlineData(false, "--urls=http://localhost:8100")]
    [InlineData(true, "migrate")]
    public void Known_arguments_are_accepted(bool expectedMigration, params string[] args)
    {
        Assert.True(CommandLine.TryParse(args, out var isMigration));
        Assert.Equal(expectedMigration, isMigration);
    }

    [Theory]
    [InlineData("migrate", "extra")]
    [InlineData("migrate", "--verbose")]
    [InlineData("migrat")]
    public void Unknown_arguments_are_rejected(params string[] args)
    {
        Assert.False(CommandLine.TryParse(args, out _));
    }
}
