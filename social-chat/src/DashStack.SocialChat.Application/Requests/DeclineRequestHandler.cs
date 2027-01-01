using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Application.Requests;

/// <summary>Declines a request. The sender is not told. Declining again changes nothing.</summary>
public sealed class DeclineRequestHandler(IRequestRepository requests, TimeProvider time)
{
    public Task<Result<ChatRequest>> HandleAsync(CurrentUser user, Guid requestId, CancellationToken cancellationToken)
    {
        var now = time.GetUtcNow();
        return requests.ChangeAsync(requestId, user.Id, request => request.Decline(user.Id, now), beforeSave: null, cancellationToken);
    }
}
