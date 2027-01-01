namespace DashStack.SocialChat.Domain.Requests;

/// <summary>Where I find a request.</summary>
public enum RequestBox
{
    /// <summary>I received it.</summary>
    Incoming,

    /// <summary>I sent it.</summary>
    Outgoing,
}

/// <summary>The form in the address, which is in lower case.</summary>
public static class RequestBoxCode
{
    public const string Incoming = "incoming";
    public const string Outgoing = "outgoing";

    public static RequestBox? Parse(string code) => code switch
    {
        Incoming => RequestBox.Incoming,
        Outgoing => RequestBox.Outgoing,
        _ => null,
    };
}
