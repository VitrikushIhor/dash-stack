using DashStack.SocialChat.Domain.Conversations;

namespace DashStack.SocialChat.Application.Conversations;

/// <summary>Turns a place in the list of chats into text for the client and back. It works only for the same person.</summary>
public interface IConversationCursors
{
    string Write(string userId, ConversationCursor cursor);

    /// <summary>Returns null for a text that this service did not write for this person.</summary>
    ConversationCursor? Read(string userId, string text);
}

public sealed record ConversationCursor(ConversationKind? Kind, ConversationPosition Position);
