namespace DashStack.SocialChat.Domain.Partners;

/// <summary>Whom to show for a language.</summary>
public enum Speakers
{
    /// <summary>People whose native language it is.</summary>
    Native,

    /// <summary>Also people who learn it.</summary>
    All,
}

/// <summary>The form in the address, which is in lower case.</summary>
public static class SpeakersCode
{
    public const string Native = "native";
    public const string All = "all";

    public static Speakers? Parse(string code) => code switch
    {
        Native => Speakers.Native,
        All => Speakers.All,
        _ => null,
    };
}
