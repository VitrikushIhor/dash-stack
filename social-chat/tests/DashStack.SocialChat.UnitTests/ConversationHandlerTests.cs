using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Application.Groups;
using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Groups;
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

    [Fact]
    public async Task Page_of_a_group_names_everyone_once_and_counts_readers_only_of_my_texts()
    {
        _chat.Messages =
        [
            Message(1, "anna", SystemEvent.Created),
            Message(2, "anna"),
            Message(3, "ben"),
            Message(4, "deleted"),
            Message(5, "anna", SystemEvent.Removed, "ben"),
            Message(6, "anna"),
        ];

        var page = (await ReadAsync(null, null)).Value!;

        Assert.Equal(["anna True", "ben True", "deleted False"], page.People.Select(item => $"{item.UserId} {item.Person is not null}"));
        Assert.Equal([new ReadCount(2, 3), new ReadCount(6, 3)], page.ReadCounts);
        Assert.Equal(["people anna,ben,deleted", "readers anna 2,6"], _chat.Questions);
    }

    [Fact]
    public async Task Page_without_my_texts_or_of_a_direct_chat_asks_for_nothing_more()
    {
        Assert.Empty((await ReadAsync(null, null)).Value!.People);
        (_chat.Kind, _chat.Messages) = (ConversationKind.Direct, [Message(1, "anna")]);

        var page = (await ReadAsync(null, null)).Value!;

        Assert.Equal((1, 0, 0), (page.Items.Count, page.People.Count, page.ReadCounts.Count));
        Assert.Empty(_chat.Questions);
    }

    private static MessageView Message(long seq, string senderId, SystemEvent? what = null, string? subjectId = null) => new(
        Guid.NewGuid(), Guid.Empty, seq, what is null ? MessageKind.Text : MessageKind.System, senderId, ClientMessageId: null, Body: null, Now, what, subjectId);

    private Task<Result<MessagePage>> ReadAsync(string? beforeSeq, string? afterSeq) => new GetMessagesHandler(_chat, _chat, _chat).HandleAsync(
        Anna,
        Guid.CreateVersion7(),
        new GetMessagesQuery(beforeSeq is null ? [] : [beforeSeq], afterSeq is null ? [] : [afterSeq]),
        TestContext.Current.CancellationToken);

    /// <summary>A group where Anna can read the messages in the list.</summary>
    private sealed class FakeChat : IConversationReader, IReadMarkRepository, IGroupReader
    {
        public long? JoinedSeq { get; set; }

        public MessageSearch? Search { get; private set; }

        public ConversationKind Kind { get; set; } = ConversationKind.Group;

        public IReadOnlyList<MessageView> Messages { get; set; } = [];

        public List<string> Questions { get; } = [];

        public Task<Membership?> FindMembershipAsync(string userId, Guid conversationId, CancellationToken cancellationToken) =>
            Task.FromResult(JoinedSeq is { } joinedSeq ? new Membership(Kind, joinedSeq) : null);

        public Task<IReadOnlyDictionary<string, GroupPerson>> FindPeopleAsync(IReadOnlyCollection<string> userIds, CancellationToken cancellationToken)
        {
            Questions.Add($"people {string.Join(',', userIds)}");
            return Task.FromResult<IReadOnlyDictionary<string, GroupPerson>>(
                userIds.Where(id => id != "deleted").ToDictionary(id => id, id => new GroupPerson(id, id, AvatarKey: null, [])));
        }

        public Task<IReadOnlyList<ReadCount>> CountReadersAsync(
            Guid conversationId,
            string authorId,
            IReadOnlyCollection<long> seqs,
            CancellationToken cancellationToken)
        {
            Questions.Add($"readers {authorId} {string.Join(',', seqs)}");
            return Task.FromResult<IReadOnlyList<ReadCount>>([.. seqs.Select(seq => new ReadCount(seq, 3))]);
        }

        public Task<IReadOnlyList<MessageView>> ListMessagesAsync(MessageSearch search, CancellationToken cancellationToken)
        {
            Search = search;
            return Task.FromResult(Messages);
        }

        public Task<IReadOnlyList<StoredConversation>> ListAsync(ConversationSearch search, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<int> CountUnreadAsync(string userId, CancellationToken cancellationToken) => throw new NotSupportedException();

        public Task<StoredConversation?> FindAsync(string userId, Guid conversationId, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<ReadMark?> MoveAsync(Guid conversationId, string userId, long seq, CancellationToken cancellationToken) => throw new NotSupportedException();

        public Task<ILookup<string, ReadCount>> CountReadersAfterMoveAsync(Guid conversationId, string readerId, long previousSeq, long seq, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<ILookup<Guid, StoredMember>> ListMembersAsync(IReadOnlyCollection<Guid> groupIds, CancellationToken cancellationToken) => throw new NotSupportedException();

        public Task<IReadOnlyList<GroupInvite>> ListSentInvitesAsync(Guid groupId, DateTimeOffset now, CancellationToken cancellationToken) => throw new NotSupportedException();

        public Task<IReadOnlyList<ReceivedInvite>> ListReceivedInvitesAsync(InviteSearch search, CancellationToken cancellationToken) => throw new NotSupportedException();

        public Task<int> CountReceivedInvitesAsync(string userId, DateTimeOffset now, CancellationToken cancellationToken) => throw new NotSupportedException();
    }
}
