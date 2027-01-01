using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Conversations;
using Microsoft.EntityFrameworkCore;

namespace DashStack.SocialChat.Infrastructure.Persistence.Conversations;

internal sealed class ConversationRepository(SocialChatDbContext database) : IConversationRepository
{
    public Task<Guid?> FindDirectAsync(UserPair pair, CancellationToken cancellationToken) =>
        database.Conversations
            .Where(conversation => conversation.UserLowId == pair.LowId && conversation.UserHighId == pair.HighId)
            .Select(conversation => (Guid?)conversation.Id)
            .SingleOrDefaultAsync(cancellationToken);

    public Task AddDirectAsync(DirectConversation conversation, CancellationToken cancellationToken)
    {
        var (lowId, highId) = (conversation.Members.LowId, conversation.Members.HighId);
        var message = conversation.FirstMessage;
        database.Conversations.Add(new ConversationRow
        {
            Id = conversation.Id,
            Kind = ConversationKind.Direct,
            UserLowId = lowId,
            UserHighId = highId,
            LastSeq = message.Seq,
            LastMessageAt = message.CreatedAt,
            CreatedAt = conversation.CreatedAt,
            Members = [Member(lowId), Member(highId)],
            Messages =
            [
                new MessageRow
                {
                    Id = message.Id,
                    Seq = message.Seq,
                    Kind = MessageKind.Text,
                    SenderId = message.SenderId,
                    Body = message.Body,
                    CreatedAt = message.CreatedAt,
                },
            ],
        });
        return database.SaveChangesAsync(cancellationToken);
    }

    private static ConversationMemberRow Member(string userId) =>
        new() { UserId = userId, Kind = ConversationKind.Direct, Role = MemberRole.Member };
}
