using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Conversations;

namespace DashStack.SocialChat.Application.Conversations;

public interface IConversationRepository
{
    /// <summary>The one to one chat of two people.</summary>
    Task<Guid?> FindDirectAsync(UserPair pair, CancellationToken cancellationToken);

    /// <summary>Adds the chat with both members and the first message. Call it inside of <see cref="Requests.IRequestRepository.LockPairAsync"/>.</summary>
    Task AddDirectAsync(DirectConversation conversation, CancellationToken cancellationToken);
}
