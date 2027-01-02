using DashStack.SocialChat.Api.Authentication;
using DashStack.SocialChat.Api.Hubs;
using DashStack.SocialChat.Api.Limits;

namespace DashStack.SocialChat.UnitTests;

public sealed class SettingsTests
{
    [Theory]
    [InlineData(true, "https://example.com")]
    [InlineData(true, "http://localhost:3000", "https://example.com")]
    [InlineData(false)]
    [InlineData(false, "*")]
    [InlineData(false, "null")]
    [InlineData(false, "example.com")]
    [InlineData(false, "https://example.com/")]
    [InlineData(false, "https://example.com:443")]
    [InlineData(false, "https://example.com", "https://Example.com")]
    public void Hub_origins_must_be_written_as_a_browser_sends_them(bool isValid, params string[] origins)
    {
        Assert.Equal(isValid, new HubAccessOptions { AllowedOrigins = origins }.IsValid());
    }

    [Theory]
    [InlineData(true, "http://backend:8000/api/auth/.well-known/jwks.json")]
    [InlineData(false, null)]
    [InlineData(false, "/api/auth/.well-known/jwks.json")]
    [InlineData(false, "file:///etc/jwks.json")]
    public void Key_set_needs_an_absolute_http_address(bool isValid, string? address)
    {
        var options = new ServiceTokenOptions { KeySetUrl = address is null ? null : new Uri(address, UriKind.RelativeOrAbsolute) };

        Assert.Equal(isValid, options.IsValid());
    }

    [Theory]
    [InlineData(true, 1, 1, 1, 1, 1)]
    [InlineData(false, 0, 1, 1, 1, 1)]
    [InlineData(false, 1, 0, 1, 1, 1)]
    [InlineData(false, 1, 1, 0, 1, 1)]
    [InlineData(false, 1, 1, 1, -1, 1)]
    [InlineData(false, 1, 1, 1, 1, 0)]
    public void Every_limit_is_greater_than_zero(bool isValid, int requests, int attempts, int searches, int saves, int messages)
    {
        var options = new LimitOptions
        {
            RequestsPerDay = requests,
            RequestAttemptsPerMinute = attempts,
            SearchesPerMinute = searches,
            ProfileSavesPerMinute = saves,
            MessagesPerTenSeconds = messages,
        };

        Assert.Equal(isValid, options.IsValid());
        Assert.True(new LimitOptions().IsValid());
    }

    [Theory]
    [InlineData(true, 2, 1, 1, 1)]
    [InlineData(false, 1, 1, 1, 1)]
    [InlineData(false, 2, 0, 1, 1)]
    [InlineData(false, 2, 1, 0, 1)]
    [InlineData(false, 2, 1, 1, 0)]
    public void Group_has_a_place_for_another_person_and_every_limit_is_greater_than_zero(bool isValid, int people, int groups, int invites, int changes)
    {
        var options = new LimitOptions { PeoplePerGroup = people, GroupsPerDay = groups, GroupInvitesPerDay = invites, GroupChangesPerMinute = changes };

        Assert.Equal(isValid, options.IsValid());
    }

    [Theory]
    [InlineData(true, 1, 1)]
    [InlineData(false, 0, 1)]
    [InlineData(false, 2, 1)]
    [InlineData(false, 1, 3600)]
    public void Regular_refresh_is_between_the_read_limit_and_the_key_age(bool isValid, int minimumSeconds, int refreshSeconds)
    {
        var options = new ServiceTokenOptions
        {
            KeySetUrl = new Uri("http://backend:8000/jwks.json"),
            MinimumRefreshInterval = TimeSpan.FromSeconds(minimumSeconds),
            RefreshInterval = TimeSpan.FromSeconds(refreshSeconds),
        };

        Assert.Equal(isValid, options.IsValid());
    }
}
