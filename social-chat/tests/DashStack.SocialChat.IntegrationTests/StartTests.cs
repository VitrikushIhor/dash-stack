namespace DashStack.SocialChat.IntegrationTests;

public sealed class StartTests(CoreApi coreApi) : IClassFixture<CoreApi>
{
    [Theory]
    [InlineData("ServiceToken:KeySetUrl", "not-an-address", "KeySetUrl")]
    [InlineData("Hub:AllowedOrigins:0", "*", "AllowedOrigins")]
    public void Wrong_setting_stops_the_start(string setting, string value, string expectedError)
    {
        var error = Assert.ThrowsAny<Exception>(
            () => new SocialChatApi(coreApi, settings: new Dictionary<string, string> { [setting] = value }));

        Assert.Contains(expectedError, error.ToString(), StringComparison.Ordinal);
    }
}
