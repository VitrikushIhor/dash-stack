using System.Security.Claims;
using DashStack.SocialChat.Api.Authentication;
using DashStack.SocialChat.Application.Identity;

namespace DashStack.SocialChat.UnitTests;

public sealed class CurrentUserTests
{
    [Theory]
    [InlineData("MODERATOR", PlatformRole.Moderator)]
    [InlineData("SENIOR_MODERATOR", PlatformRole.SeniorModerator)]
    [InlineData("PLATFORM_ADMIN", PlatformRole.PlatformAdmin)]
    [InlineData("SOMETHING_NEW", null)]
    [InlineData(null, null)]
    public void User_has_the_values_of_the_token(string? role, PlatformRole? expectedRole)
    {
        Assert.Equal(new CurrentUser("user-1", "session-1", expectedRole), CreatePrincipal("user-1", "session-1", role).GetCurrentUser());
    }

    [Theory]
    [InlineData(null, "session-1")]
    [InlineData("", "session-1")]
    [InlineData("user-1", null)]
    [InlineData("user-1", "")]
    public void User_needs_a_user_id_and_a_session_id(string? userId, string? sessionId)
    {
        var principal = CreatePrincipal(userId, sessionId, role: null);

        Assert.Null(principal.FindCurrentUser());
        Assert.Throws<InvalidOperationException>(() => principal.GetCurrentUser());
    }

    private static ClaimsPrincipal CreatePrincipal(string? userId, string? sessionId, string? role)
    {
        var claims = new Dictionary<string, string?> { ["sub"] = userId, ["sessionId"] = sessionId, ["platformRole"] = role }
            .Where(claim => claim.Value is not null)
            .Select(claim => new Claim(claim.Key, claim.Value!));
        return new ClaimsPrincipal(new ClaimsIdentity(claims, "test"));
    }
}
