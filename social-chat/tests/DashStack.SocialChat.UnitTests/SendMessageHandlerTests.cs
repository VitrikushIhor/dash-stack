using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.UnitTests;

public sealed class SendMessageHandlerTests
{
    private static readonly DateTimeOffset Now = new(2027, 1, 1, 12, 0, 0, TimeSpan.Zero);
    private static readonly Guid Chat = Guid.CreateVersion7();
    private static readonly CurrentUser Anna = new("anna", "session-1", PlatformRole: null);

    private readonly FakeChat _chat = new();

    [Fact]
    public async Task Members_are_told_after_the_commit_and_without_a_held_lock()
    {
        var result = await SendAsync();

        Assert.Equal(["count", "lock", "find", "add 5", "commit", "release", "event anna,ben"], _chat.Steps);
        Assert.Equal((5, "Hi", Chat), (result.Value?.Seq, result.Value?.Body, result.Value?.ConversationId));
    }

    [Fact]
    public async Task Repeat_returns_the_first_message_and_tells_nobody()
    {
        _chat.Sent = Saved();

        Assert.Same(_chat.Sent.Message, (await SendAsync()).Value);
        Assert.Equal(["count", "lock", "find", "release"], _chat.Steps);
    }

    [Fact]
    public async Task Stranger_gets_not_found()
    {
        _chat.IsMember = false;

        Assert.Equal(ErrorCode.NotFound, (await SendAsync()).Failure?.Code);
        Assert.Equal(["count", "lock"], _chat.Steps);
    }

    [Fact]
    public async Task Wrong_text_does_not_count()
    {
        Assert.Equal(ErrorCode.ValidationFailed, (await SendAsync("")).Failure?.Code);
        Assert.Empty(_chat.Steps);
    }

    [Fact]
    public async Task Repeat_of_a_message_from_before_joining_again_needs_a_new_id()
    {
        _chat.Sent = Saved(isVisible: false);

        var failure = (await SendAsync()).Failure;

        Assert.Equal([new FieldError("ClientMessageId", FieldErrorReason.Duplicate)], failure?.Fields);
        Assert.Equal(["count", "lock", "find", "release"], _chat.Steps);
    }

    [Fact]
    public async Task Above_the_limit_a_message_from_before_joining_again_is_not_returned()
    {
        (_chat.NextAttemptAt, _chat.CanRepeat, _chat.Sent) = (Now.AddSeconds(3), true, Saved(isVisible: false));

        Assert.Equal(ErrorCode.RateLimited, (await SendAsync()).Failure?.Code);
    }

    [Theory]
    [InlineData(true, true, null)]
    [InlineData(false, true, ErrorCode.RateLimited)]
    [InlineData(true, false, ErrorCode.RateLimited)]
    public async Task Above_the_limit_only_a_saved_message_is_returned(bool isSaved, bool canRepeat, ErrorCode? expected)
    {
        _chat.NextAttemptAt = Now.AddSeconds(3);
        _chat.CanRepeat = canRepeat;
        _chat.Sent = isSaved ? Saved() : null;

        var result = await SendAsync();

        Assert.Equal((expected, expected is null ? null : Now.AddSeconds(3)), (result.Failure?.Code, result.Failure?.NextAttemptAt));
        Assert.Equal(canRepeat ? ["count", "repeat", "find"] : ["count", "repeat"], _chat.Steps);
    }

    private static SentMessage Saved(bool isVisible = true) =>
        new(new MessageView(Guid.NewGuid(), Chat, 4, MessageKind.Text, "anna", Guid.NewGuid(), "First", Now, Event: null, SubjectId: null), isVisible);

    private Task<Result<MessageView>> SendAsync(string body = "Hi") => new SendMessageHandler(_chat, _chat, _chat, new FixedTime(Now)).HandleAsync(
        Anna,
        new MessageDraft { ConversationId = Chat.ToString(), ClientMessageId = Guid.NewGuid().ToString(), Body = body },
        TestContext.Current.CancellationToken);

    /// <summary>A chat with four messages that writes down the order of the calls.</summary>
    private sealed class FakeChat : IMessageRepository, IMessageLimits, IMessageEvents
    {
        public List<string> Steps { get; } = [];

        public bool IsMember { get; set; } = true;

        public SentMessage? Sent { get; set; }

        public DateTimeOffset? NextAttemptAt { get; set; }

        public bool CanRepeat { get; set; }

        public DateTimeOffset? CountMessage(string userId)
        {
            Steps.Add("count");
            return NextAttemptAt;
        }

        public bool CountRepeat(string userId)
        {
            Steps.Add("repeat");
            return CanRepeat;
        }

        public Task<IChatTransaction?> LockChatAsync(Guid conversationId, string memberId, CancellationToken cancellationToken)
        {
            Steps.Add("lock");
            return Task.FromResult<IChatTransaction?>(IsMember ? new Transaction(Steps) : null);
        }

        public Task<SentMessage?> FindSentAsync(Guid conversationId, string senderId, Guid clientMessageId, CancellationToken cancellationToken)
        {
            Steps.Add("find");
            return Task.FromResult(Sent);
        }

        public void MessageCreated(IReadOnlyList<string> memberIds, MessageView message) => Steps.Add($"event {string.Join(',', memberIds)}");

        public void ReadUpdated(IReadOnlyList<string> userIds, ReadUpdate update) => throw new NotSupportedException();

        public void ReadCountsUpdated(string authorId, ReadCountsUpdate update) => throw new NotSupportedException();

        public void ReadCountsFailed(Guid conversationId, string errorType) => throw new NotSupportedException();

        private sealed class Transaction(List<string> steps) : IChatTransaction
        {
            public long LastSeq => 4;

            public DateTimeOffset? LastMessageAt => Now;

            public IReadOnlyList<string> MemberIds => ["anna", "ben"];

            public Task AddAsync(TextMessage message, CancellationToken cancellationToken)
            {
                steps.Add($"add {message.Seq}");
                return Task.CompletedTask;
            }

            public Task CommitAsync(CancellationToken cancellationToken)
            {
                steps.Add("commit");
                return Task.CompletedTask;
            }

            public ValueTask DisposeAsync()
            {
                steps.Add("release");
                return ValueTask.CompletedTask;
            }
        }
    }
}
