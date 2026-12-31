namespace DashStack.SocialChat.Application.Identity;

/// <summary>The signed-in person. Endpoints and hub methods pass it to a handler; the ID never comes from input.</summary>
/// <param name="Id">User ID from core-api. An opaque string; do not parse it.</param>
/// <param name="SessionId">Session ID in core-api.</param>
/// <param name="PlatformRole">Moderation role, or null for other people.</param>
public sealed record CurrentUser(string Id, string SessionId, PlatformRole? PlatformRole);
