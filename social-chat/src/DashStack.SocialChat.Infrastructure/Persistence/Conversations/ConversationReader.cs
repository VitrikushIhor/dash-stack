using DashStack.SocialChat.Application.Conversations;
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

    public Task<long?> FindJoinedSeqAsync(string userId, Guid conversationId, CancellationToken cancellationToken) =>
        database.ConversationMembers
            .Where(member => member.ConversationId == conversationId && member.UserId == userId)
            .Select(member => (long?)member.JoinedSeq)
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
            .Select(message => new MessageView(
                message.Id,
                message.ConversationId,
                message.Seq,
                message.Kind,
                message.SenderId,
                message.ClientMessageId,
                message.Body,
                message.CreatedAt))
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
        select new MyChat
        {
            Conversation = conversation,
            JoinedSeq = member.JoinedSeq,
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
                    message.CreatedAt),
            chat.UpdatedAt);

    private sealed class MyChat
    {
        public required ConversationRow Conversation { get; init; }

        public required long JoinedSeq { get; init; }

        public required DateTimeOffset UpdatedAt { get; init; }
    }
}
