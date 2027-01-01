using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Application.Requests;

public interface IRequestRepository
{
    /// <summary>
    /// Starts a transaction and waits until nobody else changes the requests or the chat between these two people. Read
    /// again after it: what was read before can be old.
    /// </summary>
    Task<IPairTransaction> LockPairAsync(UserPair pair, CancellationToken cancellationToken);

    /// <summary>
    /// The same, and nobody else sends a request of this person meanwhile. It waits for the sender first and for the pair
    /// after that, so two people who send cannot block each other for good.
    /// </summary>
    Task<IPairTransaction> LockSenderAndPairAsync(string senderId, UserPair pair, CancellationToken cancellationToken);

    Task<ChatRequest?> FindAsync(Guid id, CancellationToken cancellationToken);

    /// <summary>Requests between me and each of the others, in either direction and any state, sent after a moment.</summary>
    Task<IReadOnlyList<ChatRequest>> FindBetweenAsync(
        string myId,
        IReadOnlyCollection<string> otherIds,
        DateTimeOffset sentAfter,
        CancellationToken cancellationToken);

    /// <summary>
    /// When this person sent their request number <paramref name="number"/>, counted from the newest one, in any state. Null
    /// when they sent fewer.
    /// </summary>
    Task<DateTimeOffset?> FindSentTimeAsync(string senderId, int number, CancellationToken cancellationToken);

    /// <summary>The requests of a box that are open for its owner, the newest first.</summary>
    Task<IReadOnlyList<ChatRequest>> ListOpenAsync(RequestSearch search, CancellationToken cancellationToken);

    Task<int> CountOpenAsync(string userId, RequestBox box, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>Also marks requests of the pair that ran out of time as EXPIRED, because only one can be PENDING.</summary>
    Task AddAsync(ChatRequest request, CancellationToken cancellationToken);

    /// <summary>Saves the state and the conversation. Nothing else of a request changes.</summary>
    Task UpdateAsync(ChatRequest request, CancellationToken cancellationToken);
}

/// <summary>Disposing without a commit undoes the changes.</summary>
public interface IPairTransaction : IAsyncDisposable
{
    Task CommitAsync(CancellationToken cancellationToken);
}

/// <summary>After is the last request of the page before, or null for the first page.</summary>
public sealed record RequestSearch(string UserId, RequestBox Box, RequestPosition? After, int Limit, DateTimeOffset Now);

/// <summary>A place in the list: later first, then the greater ID.</summary>
public sealed record RequestPosition(DateTimeOffset SentAt, Guid Id);
