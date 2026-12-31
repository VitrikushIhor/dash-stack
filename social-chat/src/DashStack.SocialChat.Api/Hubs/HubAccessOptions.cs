namespace DashStack.SocialChat.Api.Hubs;

internal sealed class HubAccessOptions
{
    public const string SectionName = "Hub";

    /// <summary>Addresses of the pages that may open a hub connection, exactly as a browser sends them in Origin.</summary>
    public IReadOnlyList<string> AllowedOrigins { get; set; } = [];

    public bool IsValid() => AllowedOrigins is not [] && AllowedOrigins.All(IsOrigin);

    private static bool IsOrigin(string value) =>
        Uri.TryCreate(value, UriKind.Absolute, out var uri)
        && uri.Scheme is "http" or "https"
        && uri.GetLeftPart(UriPartial.Authority) == value;
}
