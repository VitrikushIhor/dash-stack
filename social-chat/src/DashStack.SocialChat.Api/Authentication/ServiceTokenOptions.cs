namespace DashStack.SocialChat.Api.Authentication;

internal sealed class ServiceTokenOptions
{
    public const string SectionName = "ServiceToken";

    /// <summary>How long keys are trusted without a new successful read.</summary>
    public static readonly TimeSpan MaximumKeyAge = TimeSpan.FromHours(1);

    /// <summary>Address of the public keys (JWKS) in core-api.</summary>
    public Uri? KeySetUrl { get; set; }

    /// <summary>How often the keys are read again.</summary>
    public TimeSpan RefreshInterval { get; set; } = TimeSpan.FromMinutes(5);

    /// <summary>Shortest time between two reads, whatever tokens arrive.</summary>
    public TimeSpan MinimumRefreshInterval { get; set; } = TimeSpan.FromSeconds(10);

    /// <summary>How long one read may take.</summary>
    public TimeSpan ReadTimeout { get; set; } = TimeSpan.FromSeconds(5);

    public bool IsValid() =>
        KeySetUrl is { IsAbsoluteUri: true, Scheme: "http" or "https" }
        && MinimumRefreshInterval > TimeSpan.Zero
        && RefreshInterval >= MinimumRefreshInterval
        && RefreshInterval < MaximumKeyAge
        && ReadTimeout > TimeSpan.Zero;
}
