using System.Threading.RateLimiting;

namespace DashStack.SocialChat.Api.Limits;

/// <summary>
/// Counts the calls of one person in the time before now. The limiters of .NET cannot say exactly when the next call works,
/// and they ignore <see cref="TimeProvider"/>.
/// </summary>
internal sealed class RecentCallLimiter(int limit, TimeSpan window, TimeProvider time) : RateLimiter
{
    private static readonly Lease Allowed = new(null);

    private readonly Lock _lock = new();

    // Only calls that were allowed, so there are never more than the limit.
    private readonly Queue<long> _calls = new();
    private long _lastCall = time.GetTimestamp();

    /// <summary>Null while a call still counts. ASP.NET Core forgets a person some seconds after that.</summary>
    public override TimeSpan? IdleDuration
    {
        get
        {
            lock (_lock)
            {
                var idle = time.GetElapsedTime(_lastCall) - window;
                return idle >= TimeSpan.Zero ? idle : null;
            }
        }
    }

    public override RateLimiterStatistics? GetStatistics() => null;

    protected override RateLimitLease AttemptAcquireCore(int permitCount)
    {
        lock (_lock)
        {
            var now = time.GetTimestamp();
            while (_calls.TryPeek(out var oldest) && time.GetElapsedTime(oldest, now) >= window)
            {
                _calls.Dequeue();
            }

            if (_calls.Count >= limit)
            {
                return new Lease(window - time.GetElapsedTime(_calls.Peek(), now));
            }

            _calls.Enqueue(now);
            _lastCall = now;
            return Allowed;
        }
    }

    // Nobody waits in a queue: the client gets the time of the next attempt.
    protected override ValueTask<RateLimitLease> AcquireAsyncCore(int permitCount, CancellationToken cancellationToken) =>
        new(AttemptAcquireCore(permitCount));

    private sealed class Lease(TimeSpan? retryAfter) : RateLimitLease
    {
        public override bool IsAcquired => retryAfter is null;

        public override IEnumerable<string> MetadataNames => IsAcquired ? [] : [MetadataName.RetryAfter.Name];

        public override bool TryGetMetadata(string metadataName, out object? metadata)
        {
            metadata = metadataName == MetadataName.RetryAfter.Name ? retryAfter : null;
            return metadata is not null;
        }
    }
}
