using DashStack.SocialChat.Application.Groups;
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
/// <param name="UnreadCount">
/// Messages of other people after <c>lastReadSeq</c>, without SYSTEM messages. It stops at 100, which means 100 or more.
/// </param>
/// <param name="LastReadSeq">I have read the messages up to this <c>seq</c>.</param>
/// <param name="PartnerLastReadSeq">The partner has read the messages up to this <c>seq</c>. Null for GROUP, and when the partner is not a member.</param>
/// <param name="Group">What a GROUP has besides its title. Null for DIRECT.</param>
public sealed record ConversationView(
    Guid Id,
    ConversationKind Kind,
    string? Title,
    PublicProfile? Partner,
    MessageView? LastMessage,
    DateTimeOffset UpdatedAt,
    int UnreadCount,
    long LastReadSeq,
    long? PartnerLastReadSeq,
    GroupSummary? Group)
{
    internal static ConversationView Create(
        StoredConversation conversation,
        PublicProfile? partner,
        IReadOnlyDictionary<string, GroupPerson> people) => new(
        conversation.Id,
        conversation.Kind,
        conversation.Title,
        partner,
        conversation.LastMessage,
        conversation.UpdatedAt,
        conversation.UnreadCount,
        conversation.LastReadSeq,
        conversation.PartnerLastReadSeq,
        conversation.Kind == ConversationKind.Group
            ? new GroupSummary(
                conversation.MemberCount,
                conversation.Role,
                people.NamedIn(conversation.LastMessage is { } message ? [message] : []))
            : null);
}

/// <summary>A group as one of its members sees it in the list.</summary>
/// <param name="MemberCount">People who joined, me included. Invited people do not count.</param>
/// <param name="Role">My own role.</param>
/// <param name="LastMessagePeople">Everyone whom <c>lastMessage</c> names, also people who left the group. Empty without a message.</param>
public sealed record GroupSummary(int MemberCount, MemberRole Role, IReadOnlyList<MessagePerson> LastMessagePeople);

/// <summary>A part of my chats.</summary>
/// <param name="Items">The chat with the latest message first.</param>
/// <param name="NextCursor">Send it as <c>cursor</c> with the same kind to get the next page. Null on the last page.</param>
public sealed record ConversationPage(IReadOnlyList<ConversationView> Items, string? NextCursor);
