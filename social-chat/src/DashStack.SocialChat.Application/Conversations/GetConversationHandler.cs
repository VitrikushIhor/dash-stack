using DashStack.SocialChat.Application.Groups;
using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Application.Partners;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Application.Conversations;

/// <summary>Reads one of my chats, for a direct link or a chat that is not in the loaded part of the list.</summary>
public sealed class GetConversationHandler(IConversationReader conversations, IPartnerRepository partners, IGroupReader groups)
{
    public async Task<Result<ConversationView>> HandleAsync(CurrentUser user, Guid conversationId, CancellationToken cancellationToken)
    {
        if (await conversations.FindAsync(user.Id, conversationId, cancellationToken) is not { } conversation)
        {
            return new Failure(ErrorCode.NotFound);
        }

        var partner = conversation.PartnerId is { } partnerId ? await partners.FindManyAsync([partnerId], cancellationToken) : [];
        var people = await groups.FindPeopleOfAsync(new[] { conversation }.LastGroupMessages(), cancellationToken);
        return ConversationView.Create(conversation, partner.SingleOrDefault()?.Profile, people);
    }
}
