namespace DashStack.SocialChat.Domain;

/// <summary>PostgreSQL keeps microseconds. With a smaller unit, an answer and a later read would show different times.</summary>
internal static class SavedTime
{
    public static DateTimeOffset Of(DateTimeOffset time) => time.AddTicks(-(time.Ticks % TimeSpan.TicksPerMicrosecond));

    /// <summary>The clock of another instance can be ahead. The times of the messages of a chat never go back.</summary>
    public static DateTimeOffset NotBefore(DateTimeOffset? last, DateTimeOffset now) => Of(last > now ? last.Value : now);
}
