using System.Threading.RateLimiting;
using DashStack.SocialChat.Application.Conversations;
using Microsoft.Extensions.Options;

namespace DashStack.SocialChat.Api.Limits;

/// <summary>
/// The policies of ASP.NET Core work only for HTTP requests, so the handler of a hub method asks here. Like them, this is in
/// the memory of one instance, and .NET forgets people who do not send.
/// </summary>
internal sealed class MessageLimits(IOptions<LimitOptions> options, TimeProvider time) : IMessageLimits, IDisposable
{
    private static readonly TimeSpan Window = TimeSpan.FromSeconds(10);

    private readonly PartitionedRateLimiter<string> _messages = Create(options.Value.MessagesPerTenSeconds, time);
    private readonly PartitionedRateLimiter<string> _repeats = Create(options.Value.MessagesPerTenSeconds, time);

    public DateTimeOffset? CountMessage(string userId)
    {
        using var lease = _messages.AttemptAcquire(userId);
        return lease.TryGetMetadata(MetadataName.RetryAfter, out var wait) ? time.GetUtcNow() + wait : null;
    }

    public bool CountRepeat(string userId)
    {
        using var lease = _repeats.AttemptAcquire(userId);
        return lease.IsAcquired;
    }

    public void Dispose()
    {
        _messages.Dispose();
        _repeats.Dispose();
    }

    private static PartitionedRateLimiter<string> Create(int limit, TimeProvider time) =>
        PartitionedRateLimiter.Create<string, string>(userId =>
            RateLimitPartition.Get(userId, _ => new RecentCallLimiter(limit, Window, time)));
}
