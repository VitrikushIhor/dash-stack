using System.Security.Claims;
using DashStack.SocialChat.Application.Identity;

namespace DashStack.SocialChat.Api.Authentication;

/// <summary>Claims of the service token, by the names that core-api gives them.</summary>
internal static class ServiceTokenClaims
{
    public const string UserId = "sub";
    public const string SessionId = "sessionId";
    public const string PlatformRole = "platformRole";

    /// <summary>The signed-in person, or null when the user ID or the session ID is missing.</summary>
    public static CurrentUser? FindCurrentUser(this ClaimsPrincipal principal) =>
        principal.FindFirstValue(UserId) is { Length: > 0 } userId
        && principal.FindFirstValue(SessionId) is { Length: > 0 } sessionId
            ? new CurrentUser(userId, sessionId, ParseRole(principal.FindFirstValue(PlatformRole)))
            : null;

    /// <summary>The signed-in person. Use it in endpoints and hub methods, which always need sign-in.</summary>
    public static CurrentUser GetCurrentUser(this ClaimsPrincipal principal) =>
        principal.FindCurrentUser() ?? throw new InvalidOperationException("The request has no signed-in user.");

    // A role that this service does not know gives no rights.
    private static PlatformRole? ParseRole(string? role) => role switch
    {
        "MODERATOR" => Application.Identity.PlatformRole.Moderator,
        "SENIOR_MODERATOR" => Application.Identity.PlatformRole.SeniorModerator,
        "PLATFORM_ADMIN" => Application.Identity.PlatformRole.PlatformAdmin,
        _ => null,
    };
}
