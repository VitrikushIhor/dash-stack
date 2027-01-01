using DashStack.SocialChat.Domain.Partners;

namespace DashStack.SocialChat.Application.Partners;

/// <summary>
/// Turns a place in a search result into text for the client and back. The text is encrypted, because a position has the
/// exact time of a visit, and it works only for the person who got it.
/// </summary>
public interface IPartnerCursors
{
    string Write(string userId, PartnerCursor cursor);

    /// <summary>Returns null for a text that this service did not write for this person.</summary>
    PartnerCursor? Read(string userId, string text);
}

public sealed record PartnerCursor(PartnerFilter Filter, PartnerPosition Position);
