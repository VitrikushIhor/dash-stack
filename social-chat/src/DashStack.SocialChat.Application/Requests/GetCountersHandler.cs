using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Application.Requests;

/// <summary>Counts what waits for me. Works without a profile, because the header shows it on every page.</summary>
public sealed class GetCountersHandler(IRequestRepository requests, IConversationReader conversations, TimeProvider time)
{
    public async Task<Counters> HandleAsync(CurrentUser user, CancellationToken cancellationToken) =>
        new(
            await requests.CountOpenAsync(user.Id, RequestBox.Incoming, time.GetUtcNow(), cancellationToken),
            await conversations.CountUnreadAsync(user.Id, cancellationToken));
}
