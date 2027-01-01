using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Application.Partners;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Application.Requests;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Profiles;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.UnitTests;

public sealed class RequestHandlerTests
{
    private const string Intro = "Shall we practise together?";
    private static readonly DateTimeOffset Now = new(2027, 1, 1, 12, 0, 0, TimeSpan.Zero);
    private static readonly CurrentUser Anna = new("anna", "session-1", PlatformRole: null);
    private static readonly CurrentUser Ben = new("ben", "session-2", PlatformRole: null);
    private static readonly MyProfile Mine =
        new("Me", null, null, "Europe/Kyiv", ["uk"], "en", CefrLevel.B1, [], IsDiscoverable: true, ShowsPresence: true);

    private readonly FakeProfiles _profiles = new() { Stored = new StoredProfile(Mine, Now) };
    private readonly FakePartners _partners = new() { Found = [Person("anna"), Person("ben")] };
    private readonly FakeRequests _requests = new();
    private readonly FakeEvents _events;

    public RequestHandlerTests() => _events = new FakeEvents(_requests);

    [Fact]
    public async Task Sent_request_is_saved_and_the_recipient_is_told()
    {
        var sent = (await SendAsync()).Value!;

        Assert.Equal((RequestBox.Outgoing, "ben", Intro), (sent.Box, sent.Partner.UserId, sent.Intro));
        Assert.Equal(sent.Id, Assert.Single(_requests.Stored).Id);
        var (userId, received) = Assert.Single(_events.Received);
        Assert.Equal(("ben", sent.Id, RequestBox.Incoming, "anna"), (userId, received.Id, received.Box, received.Partner.UserId));
    }

    [Fact]
    public async Task Wrong_input_is_reported_before_a_missing_profile()
    {
        _profiles.Stored = null;

        Assert.Equal(ErrorCode.ValidationFailed, (await SendAsync(intro: "short")).Failure?.Code);
        Assert.Equal(ErrorCode.ProfileRequired, (await SendAsync()).Failure?.Code);
        Assert.Equal(0, _requests.Locks);
    }

    [Fact]
    public async Task Person_whom_I_may_not_see_is_not_found_and_no_lock_is_taken()
    {
        Assert.Equal(ErrorCode.NotFound, (await SendAsync("nobody")).Failure?.Code);
        Assert.Equal(0, _requests.Locks);
        Assert.Empty(_requests.Stored);
        Assert.Empty(_events.Received);
    }

    [Fact]
    public async Task Request_that_arrives_while_waiting_for_the_lock_counts()
    {
        _requests.WhileWaiting = requests => requests.Stored.Add(
            ChatRequest.Create("ben", new ChatRequestDraft { RecipientId = "anna", Intro = Intro }, Now).Value!);

        Assert.Equal(ErrorCode.AlreadyPending, (await SendAsync()).Failure?.Code);
        Assert.Empty(_events.Received);
    }

    [Fact]
    public async Task Daily_limit_ends_exactly_24_hours_after_the_oldest_counted_request()
    {
        var day = TimeSpan.FromHours(24);
        var tick = TimeSpan.FromTicks(1);
        Store("old", Now - day - tick, RequestStatus.Pending);
        Store("first", Now - day + tick, RequestStatus.Cancelled);
        Store("second", Now - tick, RequestStatus.Declined);
        Store("third", Now, RequestStatus.Expired);

        var limited = await SendAsync();

        Assert.Equal((ErrorCode.RateLimited, Now + tick), (limited.Failure?.Code, limited.Failure?.NextAttemptAt));
        Assert.Equal(4, _requests.Stored.Count);
        Assert.Empty(_events.Received);

        _requests.Stored[1] = _requests.Stored[1] with { SentAt = Now - day };
        Assert.True((await SendAsync()).IsSuccess);
        Assert.Equal(["anna", "anna"], _requests.LockedSenders);
    }

    [Fact]
    public async Task After_the_limit_was_lowered_the_next_time_is_when_few_enough_requests_count()
    {
        foreach (var hours in new[] { 5, 4, 3, 2, 1 })
        {
            Store($"person-{hours}", Now.AddHours(-hours), RequestStatus.Pending);
        }

        Assert.Equal(Now.AddHours(21), (await SendAsync()).Failure?.NextAttemptAt);
    }

    [Fact]
    public async Task Every_other_failure_comes_before_the_daily_limit()
    {
        foreach (var person in new[] { "x", "y", "ben" })
        {
            Store(person, Now, RequestStatus.Pending);
        }

        Assert.Equal(ErrorCode.ValidationFailed, (await SendAsync(intro: "short")).Failure?.Code);
        Assert.Equal(ErrorCode.NotFound, (await SendAsync("nobody")).Failure?.Code);
        Assert.Equal(ErrorCode.AlreadyPending, (await SendAsync()).Failure?.Code);
        _requests.Stored[2] = _requests.Stored[2] with { Status = RequestStatus.Cancelled };
        Assert.Equal(ErrorCode.NotAllowed, (await SendAsync()).Failure?.Code);
        _profiles.Stored = null;
        Assert.Equal(ErrorCode.ProfileRequired, (await SendAsync()).Failure?.Code);
    }

    [Fact]
    public async Task Accepting_opens_one_chat_and_tells_the_sender_once()
    {
        var id = (await SendAsync()).Value!.Id;

        var first = (await AcceptAsync(Ben, id)).Value!;
        var second = (await AcceptAsync(Ben, id)).Value!;

        Assert.Equal(first, second);
        Assert.Equal(first.ConversationId, Assert.Single(_requests.Chats).Id);
        var (userId, accepted) = Assert.Single(_events.Accepted);
        Assert.Equal(
            ("anna", id, RequestBox.Outgoing, "ben", first.ConversationId),
            (userId, accepted.Id, accepted.Box, accepted.Partner.UserId, accepted.ConversationId));
    }

    [Fact]
    public async Task Cancel_that_wins_the_lock_leaves_no_chat()
    {
        var id = (await SendAsync()).Value!.Id;
        _requests.WhileWaiting = requests => requests.Stored[0] = requests.Stored[0] with { Status = RequestStatus.Cancelled };

        var result = await AcceptAsync(Ben, id);

        Assert.Equal((ErrorCode.NoLongerActive, RequestStatus.Cancelled), (result.Failure?.Code, result.Failure?.Status));
        Assert.Empty(_requests.Chats);
        Assert.Empty(_events.Accepted);
    }

    [Fact]
    public async Task Stranger_gets_not_found_and_does_not_take_the_lock()
    {
        var id = (await SendAsync()).Value!.Id;
        var locks = _requests.Locks;
        var stranger = new CurrentUser("stranger", "session-3", PlatformRole: null);

        Assert.Equal(ErrorCode.NotFound, (await AcceptAsync(stranger, id)).Failure?.Code);
        Assert.Equal(ErrorCode.NotFound, (await AcceptAsync(Ben, Guid.NewGuid())).Failure?.Code);
        _profiles.Stored = null;
        Assert.Equal(ErrorCode.NotFound, (await AcceptAsync(stranger, id)).Failure?.Code);
        Assert.Equal(locks, _requests.Locks);
    }

    [Fact]
    public async Task Decline_sends_no_event()
    {
        var id = (await SendAsync()).Value!.Id;
        _events.Received.Clear();

        var result = await new DeclineRequestHandler(_requests, new FixedTime(Now)).HandleAsync(Ben, id, TestContext.Current.CancellationToken);

        Assert.True(result.IsSuccess);
        Assert.Equal(RequestStatus.Declined, _requests.Stored[0].Status);
        Assert.Empty(_events.Received);
        Assert.Empty(_events.Accepted);
    }

    private void Store(string recipientId, DateTimeOffset sentAt, RequestStatus status) => _requests.Stored.Add(
        ChatRequest.Create("anna", new ChatRequestDraft { RecipientId = recipientId, Intro = Intro }, Now).Value! with { SentAt = sentAt, Status = status });

    private static RankedPartner Person(string userId) => new(
        new StoredPartner(new PublicProfile(userId, userId, null, null, ["en"], "uk", CefrLevel.A2, []), Now),
        Rank: 0);

    private Task<Result<RequestView>> SendAsync(string recipientId = "ben", string intro = Intro) =>
        new SendRequestHandler(_profiles, _partners, _requests, _requests, _events, new DailyRequestLimit(3), new FixedTime(Now)).HandleAsync(
            Anna,
            new ChatRequestDraft { RecipientId = recipientId, Intro = intro },
            TestContext.Current.CancellationToken);

    private Task<Result<OpenedChat>> AcceptAsync(CurrentUser user, Guid id) =>
        new AcceptRequestHandler(_profiles, _requests, _requests, _events, new FixedTime(Now))
            .HandleAsync(user, id, TestContext.Current.CancellationToken);

    /// <summary>Fails when an event comes before the commit: then people could hear about something that is not saved.</summary>
    private sealed class FakeEvents(FakeRequests requests) : IRequestEvents
    {
        public List<(string UserId, RequestView Request)> Received { get; } = [];

        public List<(string UserId, AcceptedRequest Request)> Accepted { get; } = [];

        public Task RequestReceivedAsync(string recipientId, RequestView request)
        {
            Assert.Contains(requests.Stored, stored => stored.Id == request.Id);
            Received.Add((recipientId, request));
            return Task.CompletedTask;
        }

        public Task RequestAcceptedAsync(string senderId, AcceptedRequest request)
        {
            Assert.Contains(requests.Chats, chat => chat.Id == request.ConversationId);
            Accepted.Add((senderId, request));
            return Task.CompletedTask;
        }
    }
}
