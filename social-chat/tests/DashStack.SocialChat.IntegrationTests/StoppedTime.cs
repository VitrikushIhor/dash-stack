namespace DashStack.SocialChat.IntegrationTests;

/// <summary>Stands still until a test moves it.</summary>
internal sealed class StoppedTime(DateTimeOffset start) : TimeProvider
{
    // Whole milliseconds, like in an answer.
    private long _ticks = start.UtcTicks - (start.UtcTicks % TimeSpan.TicksPerMillisecond);

    public override long TimestampFrequency => TimeSpan.TicksPerSecond;

    public override DateTimeOffset GetUtcNow() => new(Interlocked.Read(ref _ticks), TimeSpan.Zero);

    public override long GetTimestamp() => Interlocked.Read(ref _ticks);

    public void Advance(TimeSpan time) => Interlocked.Add(ref _ticks, time.Ticks);
}
