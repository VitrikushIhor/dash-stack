namespace DashStack.SocialChat.Domain;

/// <summary>PostgreSQL keeps microseconds. With a smaller unit, an answer and a later read would show different times.</summary>
internal static class SavedTime
{
    public static DateTimeOffset Of(DateTimeOffset time) => time.AddTicks(-(time.Ticks % TimeSpan.TicksPerMicrosecond));
}
