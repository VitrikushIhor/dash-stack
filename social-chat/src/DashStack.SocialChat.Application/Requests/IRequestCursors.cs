using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Application.Requests;

/// <summary>Turns a place in a list of requests into text for the client and back. It works only for the same person.</summary>
public interface IRequestCursors
{
    string Write(string userId, RequestCursor cursor);

    /// <summary>Returns null for a text that this service did not write for this person.</summary>
    RequestCursor? Read(string userId, string text);
}

public sealed record RequestCursor(RequestBox Box, RequestPosition Position);
