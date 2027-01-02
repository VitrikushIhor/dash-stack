using DashStack.SocialChat.Api.Observability;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace DashStack.SocialChat.UnitTests;

public sealed class SafeLoggingTests
{
    [Theory]
    [InlineData("Microsoft.AspNetCore.Hosting.Diagnostics", LogLevel.Information)]
    [InlineData("Microsoft.AspNetCore.Server.Kestrel.BadRequests", LogLevel.Debug)]
    [InlineData("Microsoft.AspNetCore.SignalR.Internal.DefaultHubDispatcher", LogLevel.Debug)]
    [InlineData("Microsoft.AspNetCore.SignalR.HubConnectionHandler", LogLevel.Debug)]
    [InlineData("Microsoft.AspNetCore.DataProtection.EntityFrameworkCore.EntityFrameworkCoreXmlRepository", LogLevel.Debug)]
    public void Configuration_cannot_turn_on_a_logger_that_writes_secrets(string category, LogLevel leakingLevel)
    {
        using var services = CreateServices(category);

        var logger = services.GetRequiredService<ILoggerFactory>().CreateLogger(category);

        Assert.False(logger.IsEnabled(leakingLevel));
        Assert.True(logger.IsEnabled(LogLevel.Warning));
    }

    [Fact]
    public void Other_loggers_keep_the_configured_level()
    {
        const string category = "DashStack.SocialChat.Anything";
        using var services = CreateServices(category);

        var logger = services.GetRequiredService<ILoggerFactory>().CreateLogger(category);

        Assert.True(logger.IsEnabled(LogLevel.Trace));
    }

    private static ServiceProvider CreateServices(string category)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                [$"LogLevel:{category}"] = "Trace",
                ["Console:LogLevel:Default"] = "Trace",
                [$"Console:LogLevel:{category}"] = "Trace",
                [$"Console:LogLevel:{category}*"] = "Trace",
                [$"LogLevel:{category}*"] = "Trace",
            })
            .Build();

        return new ServiceCollection()
            .AddLogging(logging => logging.AddConfiguration(configuration).AddConsole())
            .PostConfigure<LoggerFilterOptions>(SafeLogging.ApplyMinimumLevels)
            .BuildServiceProvider();
    }
}
