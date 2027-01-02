using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Application.Conversations;

/// <summary>What the app sent, before any check.</summary>
public sealed record MarkReadCommand(string? ConversationId, long? Seq);

/// <summary>Marks a chat as read up to a message and then tells my tabs and, in a DIRECT chat, the partner.</summary>
public sealed class MarkReadHandler(IReadMarkRepository marks, IMessageEvents events)
{
    /// <summary>Returns the mark after the call. It can be further than the command when another tab has read more.</summary>
    public async Task<Result<ReadMark>> HandleAsync(CurrentUser user, MarkReadCommand command, CancellationToken cancellationToken)
    {
        if (command.Seq is not >= 0)
        {
            var reason = command.Seq is null ? FieldErrorReason.Required : FieldErrorReason.NotSupported;
            return new Failure(ErrorCode.ValidationFailed, [new FieldError(nameof(command.Seq), reason)]);
        }

        // No chat has the empty ID, so a malformed one gets the same answer as an unknown one.
        var conversationId = Guid.TryParseExact(command.ConversationId, "D", out var id) ? id : Guid.Empty;
        if (await marks.MoveAsync(conversationId, user.Id, command.Seq.Value, cancellationToken) is not { } mark)
        {
            return new Failure(ErrorCode.NotFound);
        }

        if (mark.HasMoved)
        {
            // CH-B15: what the other members of a group see. Until then only the reader is told.
            events.ReadUpdated(
                mark.PartnerId is null ? [user.Id] : [user.Id, mark.PartnerId],
                new ReadUpdate(conversationId, user.Id, mark.Seq));
        }

        return mark;
    }
}
