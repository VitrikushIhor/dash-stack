using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Domain.Requests;

/// <summary>What there is between me and another person: requests and a one to one chat.</summary>
/// <param name="MyId">I am the one who looks or acts.</param>
/// <param name="Recent">Requests between us in either direction, sent within <see cref="ChatRequest.Wait"/>.</param>
/// <param name="ConversationId">Our chat.</param>
public sealed record Contact(string MyId, IReadOnlyList<ChatRequest> Recent, Guid? ConversationId)
{
    /// <summary>
    /// The request that waits for an answer, as I see it. There can be two, because a person who declined can send their own
    /// request while mine still looks open. Then the one that I can answer comes first. A chat needs no request.
    /// </summary>
    public ChatRequest? FindOpen(DateTimeOffset now) => ConversationId is not null
        ? null
        : Recent.Where(request => request.IsOpenFor(MyId, now)).MinBy(request => request.BoxOf(MyId));

    /// <summary>Why I cannot send a request to this person now, or null.</summary>
    public Failure? CheckNewRequest(DateTimeOffset now)
    {
        if (ConversationId is not null)
        {
            return new Failure(ErrorCode.NotAllowed);
        }

        if (FindOpen(now) is { } open)
        {
            return new Failure(ErrorCode.AlreadyPending) { Box = open.BoxOf(MyId) };
        }

        return FindWaitEnd(now) is null ? null : new Failure(ErrorCode.NotAllowed);
    }

    /// <summary>
    /// When the wait after my own last request ends. Null when it is over, while my request is open as I see it, and with a
    /// chat. A decline changes nothing here, and a request of the other person does not count.
    /// </summary>
    public DateTimeOffset? FindNextRequestTime(DateTimeOffset now) =>
        ConversationId is not null || Mine.Any(request => request.IsOpenFor(MyId, now)) ? null : FindWaitEnd(now);

    private IEnumerable<ChatRequest> Mine => Recent.Where(request => request.SenderId == MyId);

    private DateTimeOffset? FindWaitEnd(DateTimeOffset now) =>
        Mine.Max(request => (DateTimeOffset?)request.SentAt) + ChatRequest.Wait is { } end && now < end ? end : null;
}
