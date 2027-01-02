using DashStack.SocialChat.Application.Groups;
using DashStack.SocialChat.Application.Requests;
using DashStack.SocialChat.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;

namespace DashStack.SocialChat.Infrastructure.Persistence;

/// <summary>
/// Locks for what has no row yet. They end with the transaction. The order of all locks is in docs/social-chat/ARCHITECTURE.md §4:
/// a person, then a pair, then the row of a conversation.
/// </summary>
internal static class AdvisoryLocks
{
    // A lock with two numbers never meets a lock with one, which pairs have. So every transaction takes a person first and a
    // pair second, also when hashes are equal, and there is no deadlock. Two people with the same hash only wait.
    private const int PersonLocks = 1;

    /// <summary>For everything that a limit of a day counts.</summary>
    public static Task LockPersonAsync(this DatabaseFacade database, string userId, CancellationToken cancellationToken) =>
        database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock({PersonLocks}, hashtext({userId}))", cancellationToken);

    /// <summary>Two pairs with the same hash only wait for each other.</summary>
    public static Task LockPairAsync(this DatabaseFacade database, UserPair pair, CancellationToken cancellationToken)
    {
        var key = $"{pair.LowId.Length}:{pair.LowId}:{pair.HighId}";
        return database.ExecuteSqlAsync($"SELECT pg_advisory_xact_lock(hashtextextended({key}, 0))", cancellationToken);
    }

    /// <summary>Starts a transaction with its first locks. The next statement sees everything that the holders before committed.</summary>
    public static async Task<LockedTransaction> BeginLockedAsync(this DatabaseFacade database, Func<Task> lockAsync, CancellationToken cancellationToken)
    {
        var transaction = await database.BeginTransactionAsync(cancellationToken);
        try
        {
            await lockAsync();
            return new LockedTransaction(transaction);
        }
        catch
        {
            await transaction.DisposeAsync();
            throw;
        }
    }
}

internal sealed class LockedTransaction(IDbContextTransaction transaction) : IPairTransaction, IGroupTransaction
{
    public Task CommitAsync(CancellationToken cancellationToken) => transaction.CommitAsync(cancellationToken);

    public ValueTask DisposeAsync() => transaction.DisposeAsync();
}
