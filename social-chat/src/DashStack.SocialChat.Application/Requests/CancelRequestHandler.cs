using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Application.Requests;

/// <summary>Takes my request back. The answer is the same when it was declined. Cancelling again changes nothing.</summary>
public sealed class CancelRequestHandler(IRequestRepository requests, TimeProvider time)
{
    public Task<Result<ChatRequest>> HandleAsync(CurrentUser user, Guid requestId, CancellationToken cancellationToken)
    {
        var now = time.GetUtcNow();
        return requests.ChangeAsync(requestId, user.Id, request => request.Cancel(user.Id, now), beforeSave: null, cancellationToken);
    }
}
