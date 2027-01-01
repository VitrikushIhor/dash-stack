using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Application.Partners;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Application.Requests;

/// <summary>Asks another person for a chat.</summary>
public sealed class SendRequestHandler(
    IProfileRepository profiles,
    IPartnerRepository partners,
    IRequestRepository requests,
    IConversationRepository conversations,
    IRequestEvents events,
    TimeProvider time)
{
    public async Task<Result<RequestView>> HandleAsync(CurrentUser user, ChatRequestDraft draft, CancellationToken cancellationToken)
    {
        var now = time.GetUtcNow();
        var created = ChatRequest.Create(user.Id, draft, now);
        if (!created.IsSuccess)
        {
            return created.Failure;
        }

        if (await profiles.FindMineAsync(user.Id, cancellationToken) is not { } mine)
        {
            return new Failure(ErrorCode.ProfileRequired);
        }

        var request = created.Value;
        if (await partners.FindAsync(request.RecipientId, cancellationToken) is not { } recipient)
        {
            return new Failure(ErrorCode.NotFound);
        }

        await using (var transaction = await requests.LockPairAsync(request.Pair, cancellationToken))
        {
            var contact = new Contact(
                user.Id,
                await requests.FindBetweenAsync(user.Id, [request.RecipientId], now - ChatRequest.Wait, cancellationToken),
                await conversations.FindDirectAsync(request.Pair, cancellationToken));
            if (!recipient.IsDiscoverable && !contact.MakesVisible)
            {
                return new Failure(ErrorCode.NotFound);
            }

            if (contact.CheckNewRequest(now) is { } failure)
            {
                return failure;
            }

            await requests.AddAsync(request, cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }

        await events.RequestReceivedAsync(
            request.RecipientId,
            RequestView.Create(request, request.RecipientId, mine.Profile.ToPublic(user.Id)));
        return RequestView.Create(request, user.Id, recipient.Profile);
    }
}
