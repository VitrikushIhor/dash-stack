using System.Globalization;
using DashStack.SocialChat.Application.Groups;
using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Application.Conversations;

/// <summary>All values from the address, because it can repeat a parameter.</summary>
public sealed record GetMessagesQuery(IReadOnlyList<string?> BeforeSeq, IReadOnlyList<string?> AfterSeq);

/// <summary>
/// Reads a page of the history: the newest messages, the ones just before a place, or the ones just after it. There are no
/// gaps and no message twice, because <c>seq</c> never changes and the pages are next to each other.
/// </summary>
public sealed class GetMessagesHandler(IConversationReader conversations, IReadMarkRepository marks, IGroupReader groups)
{
    public const int PageSize = 50;

    public async Task<Result<MessagePage>> HandleAsync(
        CurrentUser user,
        Guid conversationId,
        GetMessagesQuery query,
        CancellationToken cancellationToken)
    {
        var beforeSeq = ReadSeq(query.BeforeSeq, out var beforeError);
        var afterSeq = ReadSeq(query.AfterSeq, out var afterError);
        if (beforeSeq is not null && afterSeq is not null)
        {
            beforeError = afterError = FieldErrorReason.NotSupported;
        }

        FieldError[] errors =
        [
            .. QueryValue.Named(nameof(GetMessagesQuery.BeforeSeq), beforeError),
            .. QueryValue.Named(nameof(GetMessagesQuery.AfterSeq), afterError),
        ];
        if (errors is not [])
        {
            return new Failure(ErrorCode.ValidationFailed, errors);
        }

        if (await conversations.FindMembershipAsync(user.Id, conversationId, cancellationToken) is not (var kind, var joinedSeq))
        {
            return new Failure(ErrorCode.NotFound);
        }

        // One more than a page shows whether there is a next one. It is the message that is farthest from the start of reading.
        var side = afterSeq is null ? RangeSide.Newest : RangeSide.Oldest;
        var found = await conversations.ListMessagesAsync(
            new MessageSearch(conversationId, Math.Max(joinedSeq, afterSeq ?? 0), beforeSeq, side, PageSize + 1),
            cancellationToken);
        MessageView[] page = [.. side == RangeSide.Oldest ? found.Take(PageSize) : found.TakeLast(PageSize)];
        if (kind == ConversationKind.Direct)
        {
            return new MessagePage(page, found.Count > PageSize, [], []);
        }

        // CH-B10: messages of people I blocked are marked here, so the client can collapse them.
        var people = await groups.FindPeopleOfAsync(page, cancellationToken);
        long[] mySeqs = [.. page.Where(message => message.Kind == MessageKind.Text && message.SenderId == user.Id).Select(message => message.Seq)];
        var readCounts = mySeqs is [] ? [] : await marks.CountReadersAsync(conversationId, user.Id, mySeqs, cancellationToken);
        return new MessagePage(page, found.Count > PageSize, people.NamedIn(page), readCounts);
    }

    private static long? ReadSeq(IReadOnlyList<string?> values, out FieldErrorReason? error)
    {
        if (QueryValue.Single(values, out error) is not { } text)
        {
            return null;
        }

        // Only digits: TryParse also takes NUL characters at the end.
        if (text.All(char.IsAsciiDigit) && long.TryParse(text, NumberStyles.None, CultureInfo.InvariantCulture, out var seq))
        {
            return seq;
        }

        error = FieldErrorReason.NotSupported;
        return null;
    }
}
