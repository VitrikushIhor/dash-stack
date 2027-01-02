using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Domain.Conversations;
using Microsoft.EntityFrameworkCore;

namespace DashStack.SocialChat.Infrastructure.Persistence.Conversations;

internal sealed class ReadMarkRepository(SocialChatDbContext database) : IReadMarkRepository
{
    public async Task<ReadMark?> MoveAsync(Guid conversationId, string userId, long seq, CancellationToken cancellationToken)
    {
        // One statement, so PostgreSQL compares again with the mark of a parallel call that was faster. It only reads the
        // row of the chat, so it never waits for a sender. What was before joining is not there to be read.
        var moved = await database.Database
            .SqlQuery<MovedMark>(
                $"""
                UPDATE conversation_members AS member
                SET last_read_seq = LEAST({seq}, chat.last_seq)
                FROM conversations AS chat
                WHERE chat.id = {conversationId}
                    AND member.conversation_id = chat.id
                    AND member.user_id = {userId}
                    AND LEAST({seq}, chat.last_seq) > GREATEST(member.last_read_seq, member.joined_seq)
                RETURNING
                    member.last_read_seq,
                    (
                        SELECT partner.user_id
                        FROM conversation_members AS partner
                        WHERE partner.conversation_id = member.conversation_id AND partner.user_id <> member.user_id AND partner.kind = 'DIRECT'
                    ) AS partner_id,
                    member.kind = 'GROUP' AS is_group,
                    (
                        -- This sees the row as it was when the statement started.
                        SELECT GREATEST(previous.last_read_seq, previous.joined_seq)
                        FROM conversation_members AS previous
                        WHERE previous.conversation_id = member.conversation_id AND previous.user_id = member.user_id
                    ) AS previous_seq
                """)
            .ToListAsync(cancellationToken);
        if (moved is [var mark])
        {
            return new ReadMark(mark.LastReadSeq, new ReadMove(mark.PreviousSeq, mark.IsGroup, mark.PartnerId));
        }

        var current = await database.ConversationMembers
            .Where(member => member.ConversationId == conversationId && member.UserId == userId)
            .Select(member => (long?)Math.Max(member.LastReadSeq, member.JoinedSeq))
            .SingleOrDefaultAsync(cancellationToken);
        return current is null ? null : new ReadMark(current.Value, Move: null);
    }

    public async Task<IReadOnlyList<ReadCount>> CountReadersAsync(
        Guid conversationId,
        string authorId,
        IReadOnlyCollection<long> seqs,
        CancellationToken cancellationToken) =>
        await database.Messages
            .Where(message => message.ConversationId == conversationId && seqs.Contains(message.Seq))
            .OrderBy(message => message.Seq)
            .Select(message => new ReadCount(message.Seq, database.ConversationMembers.Count(member =>
                member.ConversationId == conversationId
                && member.UserId != authorId
                && member.JoinedSeq < message.Seq
                && member.LastReadSeq >= message.Seq)))
            .ToListAsync(cancellationToken);

    public async Task<ILookup<string, ReadCount>> CountReadersAfterMoveAsync(
        Guid conversationId,
        string readerId,
        long previousSeq,
        long seq,
        CancellationToken cancellationToken)
    {
        // By the number and not with Take, so a person who opens a group with thousands of unread messages reads only these.
        var afterSeq = Math.Max(previousSeq, seq - IReadMarkRepository.MaxCountsInEvent);
        var texts = await database.Messages
            .Where(message => message.ConversationId == conversationId
                && message.Seq > afterSeq
                && message.Seq <= seq
                && message.Kind == MessageKind.Text
                && message.SenderId != readerId
                && database.ConversationMembers.Any(author =>
                    author.ConversationId == conversationId && author.UserId == message.SenderId && author.JoinedSeq < message.Seq))
            .OrderBy(message => message.Seq)
            .Select(message => new
            {
                AuthorId = message.SenderId!,
                message.Seq,
                Count = database.ConversationMembers.Count(member =>
                    member.ConversationId == conversationId
                    && member.UserId != message.SenderId
                    && member.JoinedSeq < message.Seq
                    && member.LastReadSeq >= message.Seq),
            })
            .ToListAsync(cancellationToken);
        return texts.ToLookup(text => text.AuthorId, text => new ReadCount(text.Seq, text.Count));
    }

    private sealed record MovedMark(long LastReadSeq, string? PartnerId, bool IsGroup, long PreviousSeq);
}
