using System.Diagnostics;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class StartTests
{
    // A real process, because WebApplicationFactory loses the error when the service stops before the factory waits for it.
    [Theory]
    [InlineData("ServiceToken__KeySetUrl", "not-an-address", "KeySetUrl")]
    [InlineData("Hub__AllowedOrigins__0", "*", "AllowedOrigins")]
    [InlineData("Limits__RequestsPerDay", "0", "Limits")]
    public async Task Wrong_setting_stops_the_start(string setting, string value, string expectedError)
    {
        var start = new ProcessStartInfo("dotnet", [typeof(Program).Assembly.Location]) { RedirectStandardError = true };
        start.Environment["ASPNETCORE_ENVIRONMENT"] = "Testing";
        start.Environment["ASPNETCORE_URLS"] = "http://127.0.0.1:0";
        start.Environment["ServiceToken__KeySetUrl"] = "http://127.0.0.1:1/jwks.json";
        start.Environment["Hub__AllowedOrigins__0"] = SocialChatApi.AllowedOrigin;
        start.Environment[setting] = value;
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(TestContext.Current.CancellationToken);
        timeout.CancelAfter(TimeSpan.FromMinutes(1));

        using var process = Process.Start(start)!;
        try
        {
            var error = await process.StandardError.ReadToEndAsync(timeout.Token);
            await process.WaitForExitAsync(timeout.Token);

            Assert.NotEqual(0, process.ExitCode);
            Assert.Contains(expectedError, error, StringComparison.Ordinal);
        }
        finally
        {
            process.Kill();
        }
    }
}
