using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Application.Requests;

/// <summary>Accepts a request and opens the chat with its first message in one transaction. Accepting again returns the same chat.</summary>
public sealed class AcceptRequestHandler(
    IProfileRepository profiles,
    IRequestRepository requests,
    IConversationRepository conversations,
    IRequestEvents events,
    TimeProvider time)
{
    public async Task<Result<OpenedChat>> HandleAsync(CurrentUser user, Guid requestId, CancellationToken cancellationToken)
    {
        // Before the transaction: after the commit nothing may fail any more. Requests are deleted with the profile, so
        // without one this person is a stranger, like in the other answers.
        if (await profiles.FindMineAsync(user.Id, cancellationToken) is not { } mine)
        {
            return new Failure(ErrorCode.NotFound);
        }

        var now = time.GetUtcNow();
        var newId = Guid.CreateVersion7(now);
        var result = await requests.ChangeAsync(
            requestId,
            user.Id,
            request => request.Accept(user.Id, newId, now),
            accepted => conversations.AddDirectAsync(DirectConversation.Open(newId, accepted, now), cancellationToken),
            cancellationToken);
        if (!result.IsSuccess)
        {
            return result.Failure;
        }

        var request = result.Value;
        var conversationId = request.ConversationId!.Value;
        if (conversationId == newId)
        {
            var view = RequestView.Create(request, request.SenderId, mine.Profile.ToPublic(user.Id));
            await events.RequestAcceptedAsync(
                request.SenderId,
                new AcceptedRequest(view.Id, view.Box, view.Partner, view.Intro, view.SentAt, view.ExpiresAt, conversationId));
        }

        return new OpenedChat(conversationId);
    }
}
