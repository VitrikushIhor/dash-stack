using System.Threading.RateLimiting;
using DashStack.SocialChat.Api.Limits;

namespace DashStack.SocialChat.UnitTests;

public sealed class RecentCallLimiterTests
{
    private static readonly TimeSpan Minute = TimeSpan.FromMinutes(1);
    private static readonly TimeSpan Tick = TimeSpan.FromTicks(1);

    private readonly MovingTime _time = new(new(2027, 1, 1, 12, 0, 0, TimeSpan.Zero));

    [Fact]
    public void Call_works_again_exactly_when_the_oldest_one_is_a_minute_old()
    {
        using var limiter = new RecentCallLimiter(2, Minute, _time);
        Assert.Null(Call(limiter));
        _time.Advance(TimeSpan.FromSeconds(20));
        Assert.Null(Call(limiter));

        Assert.Equal(TimeSpan.FromSeconds(40), Call(limiter));
        _time.Advance(TimeSpan.FromSeconds(40) - Tick);
        Assert.Equal(Tick, Call(limiter));
        _time.Advance(Tick);
        Assert.Null(Call(limiter));
        // The second call still counts. Rejected calls did not.
        Assert.Equal(TimeSpan.FromSeconds(20), Call(limiter));
    }

    [Fact]
    public async Task Parallel_calls_do_not_pass_the_limit()
    {
        using var limiter = new RecentCallLimiter(50, Minute, _time);

        var waits = await Task.WhenAll(Enumerable.Range(0, 500).Select(_ => Task.Run(() => Call(limiter), TestContext.Current.CancellationToken)));

        Assert.Equal(50, waits.Count(wait => wait is null));
    }

    [Fact]
    public async Task People_are_forgotten_only_when_no_call_of_them_counts()
    {
        var created = new List<string>();
        await using var limiter = PartitionedRateLimiter.Create<string, string>(person => RateLimitPartition.Get(person, _ =>
        {
            created.Add(person);
            return new RecentCallLimiter(1, Minute, _time);
        }));
        Assert.True(limiter.AttemptAcquire("anna").IsAcquired);

        // ASP.NET Core looks for idle people every 100 ms of real time.
        _time.Advance(Minute - Tick);
        await Task.Delay(500, TestContext.Current.CancellationToken);
        Assert.False(limiter.AttemptAcquire("anna").IsAcquired);
        Assert.Equal(["anna"], created);

        _time.Advance(TimeSpan.FromMinutes(5));
        await Task.Delay(500, TestContext.Current.CancellationToken);
        Assert.True(limiter.AttemptAcquire("anna").IsAcquired);
        Assert.Equal(["anna", "anna"], created);
    }

    /// <summary>Null when the call is allowed, otherwise the time to wait.</summary>
    private static TimeSpan? Call(RecentCallLimiter limiter)
    {
        using var lease = limiter.AttemptAcquire();
        Assert.Equal(lease.IsAcquired, !lease.TryGetMetadata(MetadataName.RetryAfter, out var wait));
        return lease.IsAcquired ? null : wait;
    }
}
