using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.UnitTests;

public sealed class ActivityRangeTests
{
    private static readonly DateTimeOffset Now = new(2027, 1, 8, 0, 30, 0, TimeSpan.Zero);

    [Theory]
    [InlineData("2027-01-09T10:00:00Z", ActivityRange.Today)]
    [InlineData("2027-01-08T00:00:00Z", ActivityRange.Today)]
    [InlineData("2027-01-07T23:59:59Z", ActivityRange.ThisWeek)]
    [InlineData("2027-01-02T00:00:00Z", ActivityRange.ThisWeek)]
    [InlineData("2027-01-01T23:59:59Z", ActivityRange.Earlier)]
    [InlineData("2027-01-08T01:00:00+02:00", ActivityRange.ThisWeek)]
    public void Range_counts_calendar_days_in_utc(string lastActiveAt, ActivityRange expected)
    {
        Assert.Equal(expected, ActivityRanges.Of(DateTimeOffset.Parse(lastActiveAt, null), Now));
    }

    [Fact]
    public void Time_of_day_of_the_visit_changes_nothing()
    {
        var visits = Enumerable.Range(0, 24).Select(hour => new DateTimeOffset(2027, 1, 1, hour, 0, 0, TimeSpan.Zero));
        var moments = Enumerable.Range(0, 24 * 8).Select(hour => new DateTimeOffset(2027, 1, 1, 23, 59, 59, TimeSpan.Zero).AddHours(hour));

        Assert.All(moments, now => Assert.Single(visits.Select(visit => ActivityRanges.Of(visit, now)).Distinct()));
    }
}
