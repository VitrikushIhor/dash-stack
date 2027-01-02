using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.UnitTests;

public sealed class ConversationHandlerTests
{
    private static readonly DateTimeOffset Now = new(2027, 1, 1, 12, 0, 0, TimeSpan.Zero);
    private static readonly CurrentUser Anna = new("anna", "session-1", PlatformRole: null);

    private readonly FakeChat _chat = new() { JoinedSeq = 0 };

    [Fact]
    public void Introduction_is_the_first_message_at_the_moment_when_the_chat_opens()
    {
        var request = ChatRequest.Create(
            "ben",
            new ChatRequestDraft { RecipientId = "anna", Intro = "Shall we practise?" },
            Now - TimeSpan.FromDays(3)).Value!;

        var chat = DirectConversation.Open(Guid.CreateVersion7(), request, Now);

        Assert.Equal((1, "ben", "Shall we practise?", Now), (chat.FirstMessage.Seq, chat.FirstMessage.SenderId, chat.FirstMessage.Body, chat.FirstMessage.CreatedAt));
        Assert.Equal((request.Pair, Now), (chat.Members, chat.CreatedAt));
    }

    [Theory]
    [InlineData(null, null, 0, null, RangeSide.Newest)]
    [InlineData("7", null, 0, 7, RangeSide.Newest)]
    [InlineData(null, "7", 7, null, RangeSide.Oldest)]
    public async Task History_is_read_from_the_side_of_the_parameter(string? beforeSeq, string? afterSeq, int expectedAfter, int? expectedBefore, RangeSide side)
    {
        await ReadAsync(beforeSeq, afterSeq);

        Assert.Equal((expectedAfter, expectedBefore, side), (_chat.Search!.AfterSeq, _chat.Search.BeforeSeq, _chat.Search.Side));
    }

    [Theory]
    [InlineData("3", 9)]
    [InlineData("12", 12)]
    public async Task Missed_messages_never_start_before_joining(string afterSeq, int expected)
    {
        _chat.JoinedSeq = 9;

        await ReadAsync(beforeSeq: null, afterSeq);

        Assert.Equal(expected, _chat.Search?.AfterSeq);
    }

    [Fact]
    public async Task Both_parameters_are_an_error_before_the_chat_is_read()
    {
        _chat.JoinedSeq = null;

        var result = await ReadAsync("2", "1");

        Assert.Equal(
            [new FieldError("BeforeSeq", FieldErrorReason.NotSupported), new FieldError("AfterSeq", FieldErrorReason.NotSupported)],
            result.Failure?.Fields);
    }

    [Fact]
    public async Task Stranger_gets_not_found_and_no_messages_are_read()
    {
        _chat.JoinedSeq = null;

        Assert.Equal(ErrorCode.NotFound, (await ReadAsync(null, null)).Failure?.Code);
        Assert.Null(_chat.Search);
    }

    private Task<Result<MessagePage>> ReadAsync(string? beforeSeq, string? afterSeq) => new GetMessagesHandler(_chat).HandleAsync(
        Anna,
        Guid.CreateVersion7(),
        new GetMessagesQuery(beforeSeq is null ? [] : [beforeSeq], afterSeq is null ? [] : [afterSeq]),
        TestContext.Current.CancellationToken);

    private sealed class FakeChat : IConversationReader
    {
        public long? JoinedSeq { get; set; }

        public MessageSearch? Search { get; private set; }

        public Task<long?> FindJoinedSeqAsync(string userId, Guid conversationId, CancellationToken cancellationToken) => Task.FromResult(JoinedSeq);

        public Task<IReadOnlyList<MessageView>> ListMessagesAsync(MessageSearch search, CancellationToken cancellationToken)
        {
            Search = search;
            return Task.FromResult<IReadOnlyList<MessageView>>([]);
        }

        public Task<IReadOnlyList<StoredConversation>> ListAsync(ConversationSearch search, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<int> CountUnreadAsync(string userId, CancellationToken cancellationToken) => throw new NotSupportedException();

        public Task<StoredConversation?> FindAsync(string userId, Guid conversationId, CancellationToken cancellationToken) =>
            throw new NotSupportedException();
    }
}
