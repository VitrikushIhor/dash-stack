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
            Assert.True(contact.MakesVisible);
            Assert.Equal(day < 14, contact.FindOpen(now) is not null);
            Assert.Equal(day < 14 ? ErrorCode.AlreadyPending : ErrorCode.NotAllowed, contact.CheckNewRequest(now)?.Code);
            Assert.Equal(day < 14 ? RequestBox.Outgoing : null, contact.CheckNewRequest(now)?.Box);
        }

        Assert.Null(contact.CheckNewRequest(Sent.AddDays(30)));
    }

    [Theory]
    [InlineData(0, ErrorCode.NotAllowed)]
    [InlineData(29, ErrorCode.NotAllowed)]
    [InlineData(30, null)]
    public void After_cancelling_the_wait_also_counts_from_sending(int day, ErrorCode? expected)
    {
        var contact = new Contact(Me, [Request(Me, Other, RequestStatus.Cancelled)], null);

        Assert.Equal(expected, contact.CheckNewRequest(Sent.AddDays(day))?.Code);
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
        Assert.Null(new Contact(Me, [Request(Other, Me, stored)], null).CheckNewRequest(Sent));
    }

    [Fact]
    public void Request_that_I_can_answer_comes_before_my_own()
    {
        var mine = Request(Me, Other, RequestStatus.Declined);
        var theirs = Request(Other, Me, RequestStatus.Pending);

        Assert.Equal(theirs, new Contact(Me, [mine, theirs], null).FindOpen(Sent));
    }

    [Fact]
    public void People_with_a_chat_need_no_request()
    {
        var contact = new Contact(Me, [Request(Me, Other, RequestStatus.Declined)], Guid.NewGuid());

        Assert.Null(contact.FindOpen(Sent));
        Assert.Equal(ErrorCode.NotAllowed, contact.CheckNewRequest(Sent)?.Code);
        Assert.True(contact.MakesVisible);
    }

    [Fact]
    public void Strangers_can_ask_but_do_not_see_a_hidden_profile()
    {
        var contact = new Contact(Me, [], null);

        Assert.Null(contact.CheckNewRequest(Sent));
        Assert.False(contact.MakesVisible);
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
