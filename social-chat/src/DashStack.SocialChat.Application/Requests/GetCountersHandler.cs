using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Application.Groups;
using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Application.Requests;

/// <summary>Counts what waits for me. Works without a profile, because the header shows it on every page.</summary>
public sealed class GetCountersHandler(
    IRequestRepository requests,
    IConversationReader conversations,
    IGroupReader groups,
    TimeProvider time)
{
    public async Task<Counters> HandleAsync(CurrentUser user, CancellationToken cancellationToken)
    {
        var now = time.GetUtcNow();
        return new Counters(
            await requests.CountOpenAsync(user.Id, RequestBox.Incoming, now, cancellationToken),
            await conversations.CountUnreadAsync(user.Id, cancellationToken),
            await groups.CountReceivedInvitesAsync(user.Id, now, cancellationToken));
    }
}
