using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Domain.Conversations;

namespace DashStack.SocialChat.Application.Conversations;

/// <summary>A chat in my list.</summary>
/// <param name="Id">ID of the chat.</param>
/// <param name="Kind">DIRECT or GROUP.</param>
/// <param name="Title">Name of the group. Null for DIRECT.</param>
/// <param name="Partner">
/// The other person of a DIRECT chat, also with a hidden profile. Null means that the account was deleted. Always null for GROUP.
/// </param>
/// <param name="LastMessage">The newest message. Null when there is none.</param>
/// <param name="UpdatedAt">When the last message was saved, or when the chat was created if there is none. The list is sorted by it.</param>
public sealed record ConversationView(
    Guid Id,
    ConversationKind Kind,
    string? Title,
    PublicProfile? Partner,
    MessageView? LastMessage,
    DateTimeOffset UpdatedAt)
{
    internal static ConversationView Create(StoredConversation conversation, PublicProfile? partner) => new(
        conversation.Id,
        conversation.Kind,
        conversation.Title,
        partner,
        conversation.LastMessage,
        conversation.UpdatedAt);
}

/// <summary>A part of my chats.</summary>
/// <param name="Items">The chat with the latest message first.</param>
/// <param name="NextCursor">Send it as <c>cursor</c> with the same kind to get the next page. Null on the last page.</param>
public sealed record ConversationPage(IReadOnlyList<ConversationView> Items, string? NextCursor);
