using DashStack.SocialChat.Application.Conversations;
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
                    ) AS partner_id
                """)
            .ToListAsync(cancellationToken);
        if (moved is [var mark])
        {
            return new ReadMark(mark.LastReadSeq, HasMoved: true, mark.PartnerId);
        }

        var current = await database.ConversationMembers
            .Where(member => member.ConversationId == conversationId && member.UserId == userId)
            .Select(member => (long?)Math.Max(member.LastReadSeq, member.JoinedSeq))
            .SingleOrDefaultAsync(cancellationToken);
        return current is null ? null : new ReadMark(current.Value, HasMoved: false, PartnerId: null);
    }

    private sealed record MovedMark(long LastReadSeq, string? PartnerId);
}
