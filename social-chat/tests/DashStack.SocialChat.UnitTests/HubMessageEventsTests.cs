using DashStack.SocialChat.Api.Conversations;
using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Domain.Conversations;

namespace DashStack.SocialChat.UnitTests;

public sealed class HubMessageEventsTests
{
    private const string Secret = "do-not-log-me";

    private static readonly MessageView Message = new(
        Guid.NewGuid(), Guid.NewGuid(), 2, MessageKind.Text, "anna", Guid.NewGuid(), Secret, DateTimeOffset.UnixEpoch, Event: null, SubjectId: null);

    private readonly ListLogger<HubMessageEvents> _logs = new();

    [Fact]
    public void Tab_that_does_not_read_never_holds_the_sender()
    {
        var hub = new FakeHub(() => new TaskCompletionSource().Task);

        new HubMessageEvents(hub, _logs).MessageCreated(["anna", "ben"], Message);

        Assert.Equal(["anna", "ben"], hub.SentTo);
        Assert.Empty(_logs.Lines);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void Failed_broadcast_is_a_warning_without_text(bool throwsAtOnce)
    {
        var error = new InvalidOperationException(Secret);

        new HubMessageEvents(new FakeHub(() => throwsAtOnce ? throw error : Task.FromException(error)), _logs).MessageCreated(["ben"], Message);

        var log = Assert.Single(_logs.Lines);
        Assert.Contains(Message.Id.ToString(), log, StringComparison.Ordinal);
        Assert.DoesNotContain(Secret, log, StringComparison.Ordinal);
    }

    [Fact]
    public void Failed_number_of_readers_is_a_warning_with_the_chat()
    {
        var update = new ReadCountsUpdate(Guid.NewGuid(), [new ReadCount(7, 2)]);
        var hub = new FakeHub(() => throw new InvalidOperationException(Secret));

        new HubMessageEvents(hub, _logs).ReadCountsUpdated("anna", update);

        var log = Assert.Single(_logs.Lines);
        Assert.Contains($"chat {update.ConversationId}", log, StringComparison.Ordinal);
        Assert.DoesNotContain(Secret, log, StringComparison.Ordinal);
        Assert.Equal(["anna"], hub.SentTo);
    }

    [Fact]
    public void Number_of_readers_that_is_not_known_is_a_warning_and_no_event()
    {
        var hub = new FakeHub(() => Task.CompletedTask);

        new HubMessageEvents(hub, _logs).ReadCountsFailed(Message.ConversationId, "TimeoutException");

        var log = Assert.Single(_logs.Lines);
        Assert.Contains($"chat {Message.ConversationId} was not sent: TimeoutException", log, StringComparison.Ordinal);
        Assert.Empty(hub.SentTo);
    }

    [Fact]
    public void Failed_read_mark_is_a_warning_with_the_chat()
    {
        var update = new ReadUpdate(Guid.NewGuid(), "anna", 7);

        new HubMessageEvents(new FakeHub(() => throw new InvalidOperationException(Secret)), _logs).ReadUpdated(["anna", "ben"], update);

        var log = Assert.Single(_logs.Lines);
        Assert.Contains($"message 7 in chat {update.ConversationId}", log, StringComparison.Ordinal);
        Assert.DoesNotContain(Secret, log, StringComparison.Ordinal);
    }
}
