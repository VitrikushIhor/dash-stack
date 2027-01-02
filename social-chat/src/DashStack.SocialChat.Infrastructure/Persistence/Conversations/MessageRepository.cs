using System.Linq.Expressions;
using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Domain.Conversations;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace DashStack.SocialChat.Infrastructure.Persistence.Conversations;

internal sealed class MessageRepository(SocialChatDbContext database) : IMessageRepository
{
    internal static readonly Expression<Func<MessageRow, MessageView>> ToView = message => new MessageView(
        message.Id,
        message.ConversationId,
        message.Seq,
        message.Kind,
        message.SenderId,
        message.ClientMessageId,
        message.Body,
        message.CreatedAt,
        message.Event,
        message.SubjectId);

    public async Task<IChatTransaction?> LockChatAsync(Guid conversationId, string memberId, CancellationToken cancellationToken)
    {
        var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        try
        {
            // Only for a member, so a stranger never makes the members wait.
            var rows = await database.Conversations
                .FromSql(
                    $"""
                    SELECT * FROM conversations
                    WHERE id = {conversationId}
                        AND EXISTS (SELECT FROM conversation_members WHERE conversation_id = {conversationId} AND user_id = {memberId})
                    FOR UPDATE
                    """)
                .AsNoTracking()
                .ToListAsync(cancellationToken);
            if (rows is [var chat])
            {
                // A new statement, because the one above saw the members as they were before the wait.
                var memberIds = await database.ConversationMembers
                    .Where(member => member.ConversationId == conversationId)
                    .Select(member => member.UserId)
                    .ToListAsync(cancellationToken);
                if (memberIds.Contains(memberId))
                {
                    return new ChatTransaction(database, transaction, chat, memberIds);
                }
            }
        }
        catch
        {
            await transaction.DisposeAsync();
            throw;
        }

        await transaction.DisposeAsync();
        return null;
    }

    public Task<SentMessage?> FindSentAsync(
        Guid conversationId,
        string senderId,
        Guid clientMessageId,
        CancellationToken cancellationToken) =>
        (from message in database.Messages.AsNoTracking()
         join member in database.ConversationMembers
             on new { message.ConversationId, UserId = message.SenderId! } equals new { member.ConversationId, member.UserId }
         where message.ConversationId == conversationId && message.SenderId == senderId && message.ClientMessageId == clientMessageId
         select new SentMessage(
             new MessageView(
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
             message.Seq > member.JoinedSeq))
        .SingleOrDefaultAsync(cancellationToken);

    private sealed class ChatTransaction(
        SocialChatDbContext database,
        IDbContextTransaction transaction,
        ConversationRow chat,
        IReadOnlyList<string> memberIds) : IChatTransaction
    {
        public long LastSeq => chat.LastSeq;

        public DateTimeOffset? LastMessageAt => chat.LastMessageAt;

        public IReadOnlyList<string> MemberIds => memberIds;

        public async Task AddAsync(TextMessage message, CancellationToken cancellationToken)
        {
            database.Messages.Add(new MessageRow
            {
                Id = message.Id,
                ConversationId = chat.Id,
                Seq = message.Seq,
                Kind = MessageKind.Text,
                SenderId = message.SenderId,
                ClientMessageId = message.ClientMessageId,
                Body = message.Body,
                CreatedAt = message.CreatedAt,
            });
            await database.SaveChangesAsync(cancellationToken);
            await database.Conversations
                .Where(row => row.Id == chat.Id)
                .ExecuteUpdateAsync(
                    update => update
                        .SetProperty(row => row.LastSeq, message.Seq)
                        .SetProperty(row => row.LastMessageAt, message.CreatedAt),
                    cancellationToken);
        }

        public Task CommitAsync(CancellationToken cancellationToken) => transaction.CommitAsync(cancellationToken);

        public ValueTask DisposeAsync() => transaction.DisposeAsync();
    }
}
