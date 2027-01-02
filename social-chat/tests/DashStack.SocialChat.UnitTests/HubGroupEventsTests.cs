using DashStack.SocialChat.Api.Groups;
using DashStack.SocialChat.Application.Groups;

namespace DashStack.SocialChat.UnitTests;

public sealed class HubGroupEventsTests
{
    private const string Secret = "do-not-log-me";

    private static readonly GroupInviteView Invite = new(Guid.NewGuid(), Secret, null, [], DateTimeOffset.UnixEpoch, DateTimeOffset.UnixEpoch);
    private static readonly GroupUpdate Update = new(Guid.NewGuid(), Secret);

    private readonly ListLogger<HubGroupEvents> _logs = new();

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void Failed_broadcast_is_a_warning_without_the_name_of_the_group(bool throwsAtOnce)
    {
        var error = new InvalidOperationException(Secret);
        var events = EventsWith(throwsAtOnce ? () => throw error : () => Task.FromException(error));

        events.InviteReceived("ben", Invite);
        events.GroupUpdated(["anna", "ben"], Update);

        Assert.Equal(2, _logs.Lines.Count);
        Assert.Contains(Invite.Id.ToString(), _logs.Lines[0], StringComparison.Ordinal);
        Assert.Contains(Update.ConversationId.ToString(), _logs.Lines[1], StringComparison.Ordinal);
        Assert.All(_logs.Lines, line => Assert.DoesNotContain(Secret, line, StringComparison.Ordinal));
    }

    [Fact]
    public void Tab_that_does_not_read_holds_nobody()
    {
        EventsWith(() => new TaskCompletionSource().Task).GroupUpdated(["anna"], Update);

        Assert.Empty(_logs.Lines);
    }

    private HubGroupEvents EventsWith(Func<Task> send) => new(new FakeHub(send), _logs);
}
