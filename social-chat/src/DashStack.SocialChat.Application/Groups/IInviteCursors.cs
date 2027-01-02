using DashStack.SocialChat.Application.Requests;

namespace DashStack.SocialChat.Application.Groups;

/// <summary>Turns a place in the list of my invites into text for the client and back. It works only for the same person.</summary>
public interface IInviteCursors
{
    string Write(string userId, RequestPosition position);

    /// <summary>Returns null for a text that this service did not write for this person.</summary>
    RequestPosition? Read(string userId, string text);
}
