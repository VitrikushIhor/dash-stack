using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.UnitTests;

public sealed class ContactTests
{
    private const string Me = "anna";
    private const string Other = "ben";
    private static readonly DateTimeOffset Sent = new(2027, 3, 1, 12, 0, 0, TimeSpan.Zero);

    [Theory]
    [InlineData(RequestStatus.Pending)]
    [InlineData(RequestStatus.Declined)]
    [InlineData(RequestStatus.Expired)]
    public void Sender_cannot_tell_a_decline_from_silence_on_any_day(RequestStatus stored)
    {
        var contact = new Contact(Me, [Request(Me, Other, stored)], null);
        // EXPIRED is stored only after the end.
        int[] days = stored == RequestStatus.Expired ? [14, 29] : [0, 13, 14, 29];

        foreach (var day in days)
        {
            var now = Sent.AddDays(day);
            Assert.Equal(day < 14, contact.FindOpen(now) is not null);
            Assert.Equal(day < 14 ? ErrorCode.AlreadyPending : ErrorCode.NotAllowed, contact.CheckNewRequest(now)?.Code);
            Assert.Equal(day < 14 ? RequestBox.Outgoing : null, contact.CheckNewRequest(now)?.Box);
            Assert.Equal(day < 14 ? null : Sent.AddDays(30), contact.FindNextRequestTime(now));
        }

        Assert.Null(contact.CheckNewRequest(Sent.AddDays(30)));
        Assert.Null(contact.FindNextRequestTime(Sent.AddDays(30)));
    }

    [Theory]
    [InlineData(0, ErrorCode.NotAllowed)]
    [InlineData(29, ErrorCode.NotAllowed)]
    [InlineData(30, null)]
    public void After_cancelling_the_wait_also_counts_from_sending(int day, ErrorCode? expected)
    {
        var contact = new Contact(Me, [Request(Me, Other, RequestStatus.Cancelled)], null);

        Assert.Equal(expected, contact.CheckNewRequest(Sent.AddDays(day))?.Code);
        Assert.Equal(expected is null ? null : Sent.AddDays(30), contact.FindNextRequestTime(Sent.AddDays(day)));
    }

    [Fact]
    public void Open_request_to_me_is_already_pending_with_its_box()
    {
        var failure = new Contact(Me, [Request(Other, Me, RequestStatus.Pending)], null).CheckNewRequest(Sent);

        Assert.Equal((ErrorCode.AlreadyPending, RequestBox.Incoming), (failure?.Code, failure?.Box));
    }

    [Theory]
    [InlineData(RequestStatus.Declined)]
    [InlineData(RequestStatus.Cancelled)]
    [InlineData(RequestStatus.Expired)]
    public void Recipient_can_ask_at_once_when_the_request_is_over(RequestStatus stored)
    {
        var contact = new Contact(Me, [Request(Other, Me, stored)], null);

        Assert.Null(contact.CheckNewRequest(Sent));
        Assert.Null(contact.FindNextRequestTime(Sent));
    }

    [Fact]
    public void Request_that_I_can_answer_comes_before_my_own()
    {
        var mine = Request(Me, Other, RequestStatus.Declined);
        var theirs = Request(Other, Me, RequestStatus.Pending);

        Assert.Equal(theirs, new Contact(Me, [mine, theirs], null).FindOpen(Sent));
    }

    [Theory]
    [InlineData(RequestStatus.Pending, false)]
    [InlineData(RequestStatus.Declined, false)]
    [InlineData(RequestStatus.Cancelled, true)]
    public void Request_from_the_other_person_does_not_change_when_I_can_ask(RequestStatus mine, bool hasTime)
    {
        var contact = new Contact(Me, [Request(Me, Other, mine), Request(Other, Me, RequestStatus.Pending)], null);

        Assert.Equal(hasTime ? Sent.AddDays(30) : null, contact.FindNextRequestTime(Sent));
    }

    [Fact]
    public void People_with_a_chat_need_no_request()
    {
        var contact = new Contact(Me, [Request(Me, Other, RequestStatus.Declined)], Guid.NewGuid());

        Assert.Null(contact.FindOpen(Sent));
        Assert.Equal(ErrorCode.NotAllowed, contact.CheckNewRequest(Sent)?.Code);
        Assert.Null(contact.FindNextRequestTime(Sent.AddDays(20)));
    }

    [Fact]
    public void Strangers_can_ask_at_once()
    {
        var contact = new Contact(Me, [], null);

        Assert.Null(contact.CheckNewRequest(Sent));
        Assert.Null(contact.FindNextRequestTime(Sent));
    }

    [Theory]
    [InlineData("a", "b")]
    [InlineData("b", "a")]
    [InlineData("B", "a")]
    public void Pair_is_the_same_from_both_sides(string first, string second)
    {
        Assert.Equal(UserPair.Of(first, second), UserPair.Of(second, first));
        Assert.True(string.CompareOrdinal(UserPair.Of(first, second).LowId, UserPair.Of(first, second).HighId) < 0);
    }

    private static ChatRequest Request(string senderId, string recipientId, RequestStatus status) =>
        ChatRequest.Create(senderId, new ChatRequestDraft { RecipientId = recipientId, Intro = "Long enough text" }, Sent).Value! with
        {
            Status = status,
        };
}
