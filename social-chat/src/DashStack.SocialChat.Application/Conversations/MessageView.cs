using DashStack.SocialChat.Application.Groups;
using DashStack.SocialChat.Domain.Conversations;

namespace DashStack.SocialChat.Application.Conversations;

/// <summary>A message as the members see it.</summary>
/// <param name="Id">ID of the message.</param>
/// <param name="ConversationId">The chat.</param>
/// <param name="Seq">Place in the chat, from 1 and without gaps.</param>
/// <param name="Kind">TEXT when a member wrote it, SYSTEM when it says what happened in a group.</param>
/// <param name="SenderId">
/// Who wrote it, or who did what a SYSTEM message says; for OWNER_CHANGED the old owner, who left. It stays when the account is deleted.
/// </param>
/// <param name="ClientMessageId">The ID that the app of the sender gave the message. Null for the introduction of a request.</param>
/// <param name="Body">
/// Plain text. Null for TEXT means that it was erased with the account of the sender. For RENAMED the new name of the group, which
/// can be erased in the same way. Null for every other SYSTEM message.
/// </param>
/// <param name="CreatedAt">When it was saved.</param>
/// <param name="Event">What a SYSTEM message says. Null for TEXT.</param>
/// <param name="SubjectId">The other person of the event: who was REMOVED, or the new owner for OWNER_CHANGED. Otherwise null.</param>
public sealed record MessageView(
    Guid Id,
    Guid ConversationId,
    long Seq,
    MessageKind Kind,
    string? SenderId,
    Guid? ClientMessageId,
    string? Body,
    DateTimeOffset CreatedAt,
    SystemEvent? Event,
    string? SubjectId)
{
    internal static MessageView Create(Guid conversationId, TextMessage message) => new(
        message.Id,
        conversationId,
        message.Seq,
        MessageKind.Text,
        message.SenderId,
        message.ClientMessageId,
        message.Body,
        message.CreatedAt,
        Event: null,
        SubjectId: null);

    internal static MessageView Create(Guid conversationId, SystemMessage message) => new(
        message.Id,
        conversationId,
        message.Seq,
        MessageKind.System,
        message.ActorId,
        ClientMessageId: null,
        Body: message.Title,
        message.CreatedAt,
        message.Event,
        message.SubjectId);

    /// <summary>Everyone whose name is needed to show the message.</summary>
    internal IEnumerable<string> PeopleIds => new[] { SenderId, SubjectId }.OfType<string>();
}

/// <summary>A person that a message of a group names, also one who left the group.</summary>
/// <param name="UserId">The same as in <c>senderId</c> or <c>subjectId</c>.</param>
/// <param name="Person">Null means that the account was deleted.</param>
public sealed record MessagePerson(string UserId, GroupPerson? Person);

/// <summary>How many people have read one of my messages in a group.</summary>
/// <param name="Seq">The message.</param>
/// <param name="Count">Members who are in the group now, joined before the message and have read it, without me.</param>
public sealed record ReadCount(long Seq, int Count);

/// <summary>A part of the history.</summary>
/// <param name="Items">The oldest first, whatever the direction of reading is.</param>
/// <param name="HasMore">
/// There are more messages in the direction of reading: newer ones with <c>afterSeq</c>, older ones otherwise.
/// </param>
/// <param name="People">Everyone whom the messages of a GROUP name, each one once. Empty for DIRECT, where the chat has the partner.</param>
/// <param name="ReadCounts">For each of my own texts in this part of a GROUP. Empty for DIRECT, where the chat has the mark of the partner.</param>
public sealed record MessagePage(
    IReadOnlyList<MessageView> Items,
    bool HasMore,
    IReadOnlyList<MessagePerson> People,
    IReadOnlyList<ReadCount> ReadCounts);

internal static class MessagePeople
{
    /// <summary>One query, whatever the number of messages is. None when they name nobody.</summary>
    public static async Task<IReadOnlyDictionary<string, GroupPerson>> FindPeopleOfAsync(
        this IGroupReader reader,
        IEnumerable<MessageView> messages,
        CancellationToken cancellationToken)
    {
        string[] userIds = [.. messages.SelectMany(message => message.PeopleIds).Distinct()];
        return userIds is [] ? new Dictionary<string, GroupPerson>() : await reader.FindPeopleAsync(userIds, cancellationToken);
    }

    public static IEnumerable<MessageView> LastGroupMessages(this IEnumerable<StoredConversation> conversations) =>
        conversations.Where(chat => chat.Kind == ConversationKind.Group).Select(chat => chat.LastMessage).OfType<MessageView>();

    public static IReadOnlyList<MessagePerson> NamedIn(this IReadOnlyDictionary<string, GroupPerson> people, IEnumerable<MessageView> messages) =>
        [.. messages.SelectMany(message => message.PeopleIds).Distinct().Select(userId => new MessagePerson(userId, people.GetValueOrDefault(userId)))];
}
