using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.UnitTests;

public sealed class MarkReadHandlerTests
{
    private static readonly Guid Chat = Guid.CreateVersion7();
    private static readonly CurrentUser Anna = new("anna", "session-1", PlatformRole: null);

    private readonly FakeMarks _marks = new();

    [Theory]
    [InlineData("ben", "event anna,ben 4")]
    [InlineData(null, "event anna 4")]
    public async Task Event_has_the_saved_mark_and_goes_to_me_and_the_partner(string? partnerId, string expected)
    {
        _marks.Mark = new ReadMark(4, new ReadMove(PreviousSeq: 2, IsGroup: false, partnerId));

        var result = await MarkAsync(Chat.ToString(), 9);

        Assert.Equal(4, result.Value?.Seq);
        Assert.Equal([$"move {Chat} anna 9", expected], _marks.Steps);
    }

    [Fact]
    public async Task Each_author_in_a_group_learns_only_the_numbers_of_their_own_messages()
    {
        _marks.Mark = new ReadMark(6, new ReadMove(PreviousSeq: 2, IsGroup: true, PartnerId: null));
        _marks.Counts = [("ben", new ReadCount(3, 1)), ("carl", new ReadCount(4, 7)), ("ben", new ReadCount(6, 2))];

        await MarkAsync(Chat.ToString(), 6);

        Assert.Equal([$"move {Chat} anna 6", "event anna 6", $"count {Chat} anna 2 6", "counts ben 3:1,6:2", "counts carl 4:7"], _marks.Steps);
    }

    [Fact]
    public async Task Mark_that_does_not_move_is_a_success_without_an_event()
    {
        _marks.Mark = new ReadMark(7, Move: null);

        Assert.Equal(7, (await MarkAsync(Chat.ToString(), 0)).Value?.Seq);
        Assert.Equal([$"move {Chat} anna 0"], _marks.Steps);
    }

    [Theory]
    [InlineData(null, FieldErrorReason.Required)]
    [InlineData(-1L, FieldErrorReason.NotSupported)]
    public async Task Wrong_place_is_named_before_the_chat_is_read(long? seq, FieldErrorReason expected)
    {
        var result = await MarkAsync("not-an-id", seq);

        Assert.Equal(ErrorCode.ValidationFailed, result.Failure?.Code);
        Assert.Equal([new FieldError("Seq", expected)], result.Failure?.Fields);
        Assert.Empty(_marks.Steps);
    }

    [Fact]
    public async Task Malformed_chat_is_looked_for_like_an_unknown_one()
    {
        Assert.Equal(ErrorCode.NotFound, (await MarkAsync("not-an-id", 1)).Failure?.Code);
        Assert.Equal([$"move {Guid.Empty} anna 1"], _marks.Steps);
    }

    private Task<Result<ReadMark>> MarkAsync(string? chat, long? seq) =>
        new MarkReadHandler(_marks, _marks).HandleAsync(Anna, new MarkReadCommand(chat, seq), TestContext.Current.CancellationToken);

    /// <summary>Writes down the order of the calls.</summary>
    private sealed class FakeMarks : IReadMarkRepository, IMessageEvents
    {
        public ReadMark? Mark { get; set; }

        public List<(string AuthorId, ReadCount Count)> Counts { get; set; } = [];

        public List<string> Steps { get; } = [];

        public Task<ReadMark?> MoveAsync(Guid conversationId, string userId, long seq, CancellationToken cancellationToken)
        {
            Steps.Add($"move {conversationId} {userId} {seq}");
            return Task.FromResult(Mark);
        }

        public Task<ILookup<string, ReadCount>> CountReadersAfterMoveAsync(
            Guid conversationId,
            string readerId,
            long previousSeq,
            long seq,
            CancellationToken cancellationToken)
        {
            Steps.Add($"count {conversationId} {readerId} {previousSeq} {seq}");
            return Task.FromResult(Counts.ToLookup(item => item.AuthorId, item => item.Count));
        }

        public Task<IReadOnlyList<ReadCount>> CountReadersAsync(
            Guid conversationId,
            string authorId,
            IReadOnlyCollection<long> seqs,
            CancellationToken cancellationToken) => throw new NotSupportedException();

        public void ReadCountsUpdated(string authorId, ReadCountsUpdate update) =>
            Steps.Add($"counts {authorId} {string.Join(',', update.ReadCounts.Select(count => $"{count.Seq}:{count.Count}"))}");

        public void ReadUpdated(IReadOnlyList<string> userIds, ReadUpdate update) => Steps.Add($"event {string.Join(',', userIds)} {update.Seq}");

        public void MessageCreated(IReadOnlyList<string> memberIds, MessageView message) => throw new NotSupportedException();
    }
}
