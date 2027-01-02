using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Domain.Conversations;
using Microsoft.EntityFrameworkCore;

namespace DashStack.SocialChat.Infrastructure.Persistence.Conversations;

internal sealed class ConversationReader(SocialChatDbContext database) : IConversationReader
{
    public async Task<IReadOnlyList<StoredConversation>> ListAsync(ConversationSearch search, CancellationToken cancellationToken)
    {
        var chats = Mine(search.UserId);
        if (search.Kind is { } kind)
        {
            chats = chats.Where(chat => chat.Conversation.Kind == kind);
        }

        if (search.After is { } after)
        {
            chats = chats.Where(chat =>
                chat.UpdatedAt < after.UpdatedAt || (chat.UpdatedAt == after.UpdatedAt && chat.Conversation.Id < after.Id));
        }

        var page = chats
            .OrderByDescending(chat => chat.UpdatedAt)
            .ThenByDescending(chat => chat.Conversation.Id)
            .Take(search.Limit);

        return await Read(page, search.UserId).ToListAsync(cancellationToken);
    }

    public Task<StoredConversation?> FindAsync(string userId, Guid conversationId, CancellationToken cancellationToken) =>
        Read(Mine(userId).Where(chat => chat.Conversation.Id == conversationId), userId).SingleOrDefaultAsync(cancellationToken);

    public Task<int> CountUnreadAsync(string userId, CancellationToken cancellationToken) =>
        Mine(userId)
            .Where(chat => chat.Conversation.LastSeq > chat.LastReadSeq)
            .SumAsync(chat => chat.UnreadCount, cancellationToken);

    public Task<Membership?> FindMembershipAsync(string userId, Guid conversationId, CancellationToken cancellationToken) =>
        database.ConversationMembers
            .Where(member => member.ConversationId == conversationId && member.UserId == userId)
            .Select(member => new Membership(member.Kind, member.JoinedSeq))
            .SingleOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyList<MessageView>> ListMessagesAsync(MessageSearch search, CancellationToken cancellationToken)
    {
        var range = database.Messages.AsNoTracking().Where(message =>
            message.ConversationId == search.ConversationId && message.Seq > search.AfterSeq);
        if (search.BeforeSeq is { } beforeSeq)
        {
            range = range.Where(message => message.Seq < beforeSeq);
        }

        var messages = await (search.Side == RangeSide.Oldest ? range.OrderBy(message => message.Seq) : range.OrderByDescending(message => message.Seq))
            .Take(search.Limit)
            .Select(MessageRepository.ToView)
            .ToListAsync(cancellationToken);
        if (search.Side == RangeSide.Newest)
        {
            messages.Reverse();
        }

        return messages;
    }

    private IQueryable<MyChat> Mine(string userId) =>
        from member in database.ConversationMembers.AsNoTracking()
        join conversation in database.Conversations on member.ConversationId equals conversation.Id
        where member.UserId == userId
        let lastReadSeq = Math.Max(member.LastReadSeq, member.JoinedSeq)
        select new MyChat
        {
            Conversation = conversation,
            JoinedSeq = member.JoinedSeq,
            LastReadSeq = lastReadSeq,
            Role = member.Role,
            // A limit that depends on the chat, and not only the number, keeps PostgreSQL on the index. With a plain number that
            // is greater than an average chat, it reads and sorts everything after the mark, also in a chat with thousands.
            UnreadCount = database.Messages
                .Where(message => message.ConversationId == conversation.Id
                    && message.Seq > lastReadSeq
                    && message.Kind == MessageKind.Text
                    && message.SenderId != userId)
                .OrderBy(message => message.Seq)
                .Take((int)Math.Max(0, Math.Min(IConversationReader.MaxUnreadCount, conversation.LastSeq - lastReadSeq)))
                .Count(),
            UpdatedAt = conversation.LastMessageAt ?? conversation.CreatedAt,
        };

    // One index lookup for each chat of the page. Not by LastSeq: when the statistics are older than the growth of a chat,
    // PostgreSQL can read all of its messages and compare each one with it.
    private IQueryable<StoredConversation> Read(IQueryable<MyChat> chats, string userId) =>
        from chat in chats
        from message in database.Messages
            .Where(message => message.ConversationId == chat.Conversation.Id && message.Seq > chat.JoinedSeq)
            .OrderByDescending(message => message.Seq)
            .Take(1)
            .DefaultIfEmpty()
        orderby chat.UpdatedAt descending, chat.Conversation.Id descending
        select new StoredConversation(
            chat.Conversation.Id,
            chat.Conversation.Kind,
            chat.Conversation.Title,
            chat.Conversation.UserLowId == userId ? chat.Conversation.UserHighId : chat.Conversation.UserLowId,
            message == null
                ? null
                : new MessageView(
                    message.Id,
                    message.ConversationId,
                    message.Seq,
                    message.Kind,
                    message.SenderId,
                    message.ClientMessageId,
                    message.Body,
                    message.CreatedAt,
                    message.Event,
                    message.SubjectId),
            chat.UpdatedAt,
            chat.UnreadCount,
            chat.LastReadSeq,
            database.ConversationMembers
                .Where(member => member.ConversationId == chat.Conversation.Id
                    && member.UserId == (chat.Conversation.UserLowId == userId ? chat.Conversation.UserHighId : chat.Conversation.UserLowId))
                .Select(member => (long?)member.LastReadSeq)
                .SingleOrDefault(),
            chat.Conversation.Kind == ConversationKind.Group
                ? database.ConversationMembers.Count(member => member.ConversationId == chat.Conversation.Id)
                : 0,
            chat.Role);

    private sealed class MyChat
    {
        public required ConversationRow Conversation { get; init; }

        public required long JoinedSeq { get; init; }

        public required long LastReadSeq { get; init; }

        public required MemberRole Role { get; init; }

        public required int UnreadCount { get; init; }

        public required DateTimeOffset UpdatedAt { get; init; }
    }
}
