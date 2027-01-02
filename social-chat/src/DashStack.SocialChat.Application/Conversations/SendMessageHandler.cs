using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Application.Conversations;

/// <summary>
/// Saves a message and then tells the members. Sending again with the same ID returns the first message and tells nobody.
/// </summary>
/// <remarks>
/// The order of the checks: the text, which needs no database, then the limit, then the chat. So every call that reaches the
/// database counts. Above the limit a person still gets a message that was saved before, as many times as the limit allows
/// messages. So a client that lost the answer gets it, and repeats are not a way around the limit.
/// </remarks>
public sealed class SendMessageHandler(
    IMessageRepository messages,
    IMessageLimits limits,
    IMessageEvents events,
    TimeProvider time)
{
    public async Task<Result<MessageView>> HandleAsync(CurrentUser user, MessageDraft draft, CancellationToken cancellationToken)
    {
        var created = NewMessage.Create(user.Id, draft);
        if (!created.IsSuccess)
        {
            return created.Failure;
        }

        var message = created.Value;
        if (limits.CountMessage(user.Id) is { } nextAttemptAt)
        {
            var saved = limits.CountRepeat(user.Id) ? await FindSentAsync(message, cancellationToken) : null;
            return saved is { IsVisible: true } ? saved.Message : new Failure(ErrorCode.RateLimited) { NextAttemptAt = nextAttemptAt };
        }

        MessageView view;
        IReadOnlyList<string> memberIds;
        await using (var chat = await messages.LockChatAsync(message.ConversationId, user.Id, cancellationToken))
        {
            if (chat is null)
            {
                return new Failure(ErrorCode.NotFound);
            }

            if (await FindSentAsync(message, cancellationToken) is { } sent)
            {
                // The ID is taken, but the message is from before this person joined again. To send the text, take a new ID.
                return sent.IsVisible
                    ? sent.Message
                    : new Failure(ErrorCode.ValidationFailed, [new FieldError(nameof(draft.ClientMessageId), FieldErrorReason.Duplicate)]);
            }

            // CH-B10: a block between the two people of a DIRECT chat returns NOT_ALLOWED here.
            // The time is read after the wait for the lock, so a later message has a later time.
            var placed = message.PlaceAfter(chat.LastSeq, chat.LastMessageAt, time.GetUtcNow());
            await chat.AddAsync(placed, cancellationToken);
            await chat.CommitAsync(cancellationToken);
            view = MessageView.Create(message.ConversationId, placed);
            memberIds = chat.MemberIds;
        }

        events.MessageCreated(memberIds, view);
        return view;
    }

    private Task<SentMessage?> FindSentAsync(NewMessage message, CancellationToken cancellationToken) =>
        messages.FindSentAsync(message.ConversationId, message.SenderId, message.ClientMessageId, cancellationToken);
}
