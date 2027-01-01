using System.Linq.Expressions;
using DashStack.SocialChat.Application.Requests;
using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Requests;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace DashStack.SocialChat.Infrastructure.Persistence.Requests;

internal sealed class RequestRepository(SocialChatDbContext database) : IRequestRepository
{
    private static readonly Expression<Func<ChatRequestRow, ChatRequest>> ToRequest = row => new ChatRequest
    {
        Id = row.Id,
        SenderId = row.SenderId,
        RecipientId = row.RecipientId,
        Intro = row.Intro,
        SentAt = row.CreatedAt,
        ExpiresAt = row.ExpiresAt,
        Status = row.Status,
        ConversationId = row.ConversationId,
    };

    // A lock with two numbers never meets a lock with one, which pairs have. So every transaction takes a sender first and a
    // pair second, also when hashes are equal, and there is no deadlock. Two senders with the same hash only wait.
    private const int SenderLocks = 1;

    public Task<IPairTransaction> LockPairAsync(UserPair pair, CancellationToken cancellationToken) =>
        LockAsync(senderId: null, pair, cancellationToken);

    public Task<IPairTransaction> LockSenderAndPairAsync(string senderId, UserPair pair, CancellationToken cancellationToken) =>
        LockAsync(senderId, pair, cancellationToken);

    private async Task<IPairTransaction> LockAsync(string? senderId, UserPair pair, CancellationToken cancellationToken)
    {
        var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
        try
        {
            if (senderId is not null)
            {
                await database.Database.ExecuteSqlAsync(
                    $"SELECT pg_advisory_xact_lock({SenderLocks}, hashtext({senderId}))",
                    cancellationToken);
            }

            // A row lock is not enough: before the first request there is no row. Two pairs with the same hash only wait for
            // each other. The next statement sees everything that the holder before committed.
            var key = $"{pair.LowId.Length}:{pair.LowId}:{pair.HighId}";
            await database.Database.ExecuteSqlAsync(
                $"SELECT pg_advisory_xact_lock(hashtextextended({key}, 0))",
                cancellationToken);
            return new PairTransaction(transaction);
        }
        catch
        {
            await transaction.DisposeAsync();
            throw;
        }
    }

    public Task<ChatRequest?> FindAsync(Guid id, CancellationToken cancellationToken) =>
        database.ChatRequests.AsNoTracking().Where(row => row.Id == id).Select(ToRequest).SingleOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyList<ChatRequest>> FindBetweenAsync(
        string myId,
        IReadOnlyCollection<string> otherIds,
        DateTimeOffset sentAfter,
        CancellationToken cancellationToken)
    {
        var sent = database.ChatRequests.Where(row => row.SenderId == myId && otherIds.Contains(row.RecipientId));
        var received = database.ChatRequests.Where(row => row.RecipientId == myId && otherIds.Contains(row.SenderId));
        return await sent.Concat(received)
            .AsNoTracking()
            .Where(row => row.CreatedAt > sentAfter)
            .Select(ToRequest)
            .ToListAsync(cancellationToken);
    }

    public Task<DateTimeOffset?> FindSentTimeAsync(string senderId, int number, CancellationToken cancellationToken) =>
        database.ChatRequests
            .Where(row => row.SenderId == senderId)
            .OrderByDescending(row => row.CreatedAt)
            .Skip(number - 1)
            .Select(row => (DateTimeOffset?)row.CreatedAt)
            .FirstOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyList<ChatRequest>> ListOpenAsync(RequestSearch search, CancellationToken cancellationToken)
    {
        var open = Open(search.UserId, search.Box, search.Now);
        if (search.After is { } after)
        {
            open = open.Where(row => row.CreatedAt < after.SentAt || (row.CreatedAt == after.SentAt && row.Id < after.Id));
        }

        return await open
            .OrderByDescending(row => row.CreatedAt)
            .ThenByDescending(row => row.Id)
            .Take(search.Limit)
            .Select(ToRequest)
            .ToListAsync(cancellationToken);
    }

    public Task<int> CountOpenAsync(string userId, RequestBox box, DateTimeOffset now, CancellationToken cancellationToken) =>
        Open(userId, box, now).CountAsync(cancellationToken);

    public async Task AddAsync(ChatRequest request, CancellationToken cancellationToken)
    {
        var pair = request.Pair;
        await database.ChatRequests
            .Where(row => row.UserLowId == pair.LowId && row.UserHighId == pair.HighId
                && row.Status == RequestStatus.Pending && row.ExpiresAt <= request.SentAt)
            .ExecuteUpdateAsync(update => update.SetProperty(row => row.Status, RequestStatus.Expired), cancellationToken);

        database.ChatRequests.Add(new ChatRequestRow
        {
            Id = request.Id,
            SenderId = request.SenderId,
            RecipientId = request.RecipientId,
            Intro = request.Intro,
            Status = request.Status,
            CreatedAt = request.SentAt,
            ExpiresAt = request.ExpiresAt,
            ConversationId = request.ConversationId,
        });
        await database.SaveChangesAsync(cancellationToken);
    }

    public Task UpdateAsync(ChatRequest request, CancellationToken cancellationToken) =>
        database.ChatRequests
            .Where(row => row.Id == request.Id)
            .ExecuteUpdateAsync(
                update => update
                    .SetProperty(row => row.Status, request.Status)
                    .SetProperty(row => row.ConversationId, request.ConversationId),
                cancellationToken);

    // ChatRequest.IsOpenFor as a query: a declined request stays in the list of its sender. When the person who declined
    // asked later and I accepted, there is a chat, and my old request is not shown any more.
    private IQueryable<ChatRequestRow> Open(string userId, RequestBox box, DateTimeOffset now)
    {
        var alive = database.ChatRequests.AsNoTracking().Where(row => row.ExpiresAt > now);
        return box == RequestBox.Incoming
            ? alive.Where(row => row.RecipientId == userId && row.Status == RequestStatus.Pending)
            : alive.Where(row => row.SenderId == userId
                && (row.Status == RequestStatus.Pending || row.Status == RequestStatus.Declined)
                && !database.Conversations.Any(chat => chat.UserLowId == row.UserLowId && chat.UserHighId == row.UserHighId));
    }

    private sealed class PairTransaction(IDbContextTransaction transaction) : IPairTransaction
    {
        public Task CommitAsync(CancellationToken cancellationToken) => transaction.CommitAsync(cancellationToken);

        public ValueTask DisposeAsync() => transaction.DisposeAsync();
    }
}
