using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.UnitTests;

public sealed class ChatRequestTests
{
    private const string Sender = "anna";
    private const string Recipient = "ben";
    private static readonly DateTimeOffset Now = new(2027, 3, 1, 12, 0, 0, TimeSpan.Zero);
    private static readonly Guid ChatId = Guid.NewGuid();

    public static TheoryData<string, bool> IntroLengths => new()
    {
        { new string('a', 9), false },
        { new string('a', 10), true },
        { new string('a', 300), true },
        { new string('a', 301), false },
        { $"  {new string('a', 9)}\n", false },
        { $"  {new string('a', 300)}\n", true },
        { string.Concat(Enumerable.Repeat("😀", 9)), false },
        { string.Concat(Enumerable.Repeat("😀", 10)), true },
        { string.Concat(Enumerable.Repeat("😀", 300)), true },
        { string.Concat(Enumerable.Repeat("😀", 301)), false },
    };

    [Theory]
    [MemberData(nameof(IntroLengths))]
    public void Introduction_has_10_to_300_code_points_after_trimming(string intro, bool isValid)
    {
        Assert.Equal(isValid, Create(Recipient, intro).IsSuccess);
    }

    [Theory]
    [InlineData(null, "Intro:Required")]
    [InlineData(" \n ", "Intro:Required")]
    [InlineData("\u200B\u200B\u200B\u200B\u200B\u200B\u200B\u200B\u200B\u200B\u200B", "Intro:Required")]
    [InlineData("Too short", "Intro:TooShort")]
    [InlineData("Turned \u202E text", "Intro:NotSupported")]
    [InlineData("With a \0 character", "Intro:NotSupported")]
    public void Wrong_introduction_has_a_reason(string? intro, string expected)
    {
        Assert.Equal([expected], Errors(Create(Recipient, intro)));
    }

    [Theory]
    [InlineData(null, "RecipientId:Required")]
    [InlineData(" ", "RecipientId:Required")]
    [InlineData(Sender, "RecipientId:NotSupported")]
    [InlineData("be\0n", "RecipientId:NotSupported")]
    public void Wrong_recipient_has_a_reason(string? recipientId, string expected)
    {
        Assert.Equal([expected], Errors(Create(recipientId, "Long enough text")));
    }

    [Fact]
    public void Every_wrong_field_is_named_at_once()
    {
        Assert.Equal(["RecipientId:Required", "Intro:Required"], Errors(Create(null, null)));
    }

    [Fact]
    public void New_request_is_open_for_14_days_in_the_precision_of_the_database()
    {
        var request = ChatRequest.Create(Sender, new ChatRequestDraft { RecipientId = Recipient, Intro = " Long enough text " }, Now.AddTicks(7)).Value!;

        Assert.Equal((Now, Now.AddDays(14)), (request.SentAt, request.ExpiresAt));
        Assert.Equal((Sender, Recipient, "Long enough text", RequestStatus.Pending), (request.SenderId, request.RecipientId, request.Intro, request.Status));
    }

    [Theory]
    [InlineData(RequestStatus.Pending, RequestStatus.Pending, RequestStatus.Pending)]
    [InlineData(RequestStatus.Declined, RequestStatus.Pending, RequestStatus.Declined)]
    [InlineData(RequestStatus.Accepted, RequestStatus.Accepted, RequestStatus.Accepted)]
    [InlineData(RequestStatus.Cancelled, RequestStatus.Cancelled, RequestStatus.Cancelled)]
    public void Only_the_recipient_sees_a_decline(RequestStatus stored, RequestStatus forSender, RequestStatus forRecipient)
    {
        var request = Request(stored);

        Assert.Equal(forSender, request.StatusFor(Sender, request.ExpiresAt.AddTicks(-1)));
        Assert.Equal(forRecipient, request.StatusFor(Recipient, request.ExpiresAt.AddTicks(-1)));
    }

    [Theory]
    [InlineData(RequestStatus.Pending)]
    [InlineData(RequestStatus.Declined)]
    public void Unanswered_and_declined_requests_expire_at_the_same_moment_for_the_sender(RequestStatus stored)
    {
        var request = Request(stored);

        Assert.Equal(RequestStatus.Expired, request.StatusFor(Sender, request.ExpiresAt));
    }

    [Theory]
    [InlineData(RequestStatus.Pending, null)]
    [InlineData(RequestStatus.Accepted, null)]
    [InlineData(RequestStatus.Declined, RequestStatus.Declined)]
    [InlineData(RequestStatus.Cancelled, RequestStatus.Cancelled)]
    [InlineData(RequestStatus.Expired, RequestStatus.Expired)]
    public void Accepting_works_while_open_and_again_after_accepting(RequestStatus stored, RequestStatus? failure)
    {
        AssertAnswer(Request(stored).Accept(Recipient, ChatId, Now), RequestStatus.Accepted, failure);
    }

    [Theory]
    [InlineData(RequestStatus.Pending, null)]
    [InlineData(RequestStatus.Declined, null)]
    [InlineData(RequestStatus.Accepted, RequestStatus.Accepted)]
    [InlineData(RequestStatus.Cancelled, RequestStatus.Cancelled)]
    [InlineData(RequestStatus.Expired, RequestStatus.Expired)]
    public void Declining_works_while_open_and_again_after_declining(RequestStatus stored, RequestStatus? failure)
    {
        AssertAnswer(Request(stored).Decline(Recipient, Now), RequestStatus.Declined, failure);
    }

    [Theory]
    [InlineData(RequestStatus.Pending, null)]
    [InlineData(RequestStatus.Declined, null)]
    [InlineData(RequestStatus.Cancelled, null)]
    [InlineData(RequestStatus.Accepted, RequestStatus.Accepted)]
    [InlineData(RequestStatus.Expired, RequestStatus.Expired)]
    public void Cancelling_a_declined_request_works_like_cancelling_an_open_one(RequestStatus stored, RequestStatus? failure)
    {
        AssertAnswer(Request(stored).Cancel(Sender, Now), RequestStatus.Cancelled, failure);
    }

    [Fact]
    public void Nobody_answers_after_the_end_without_a_background_job()
    {
        var request = Request(RequestStatus.Pending);

        Assert.True(request.Accept(Recipient, ChatId, request.ExpiresAt.AddTicks(-1)).IsSuccess);
        Assert.Equal(RequestStatus.Expired, request.Accept(Recipient, ChatId, request.ExpiresAt).Failure?.Status);
        Assert.Equal(RequestStatus.Expired, request.Decline(Recipient, request.ExpiresAt).Failure?.Status);
        Assert.Equal(RequestStatus.Expired, request.Cancel(Sender, request.ExpiresAt).Failure?.Status);
    }

    [Fact]
    public void Accepting_again_keeps_the_first_chat()
    {
        var accepted = Request(RequestStatus.Pending).Accept(Recipient, ChatId, Now).Value!;

        Assert.Equal(ChatId, accepted.ConversationId);
        Assert.Equal(accepted, accepted.Accept(Recipient, Guid.NewGuid(), Now).Value);
    }

    [Theory]
    [InlineData(RequestStatus.Pending)]
    [InlineData(RequestStatus.Accepted)]
    [InlineData(RequestStatus.Declined)]
    [InlineData(RequestStatus.Cancelled)]
    [InlineData(RequestStatus.Expired)]
    public void Wrong_side_gets_the_same_answer_in_every_state(RequestStatus stored)
    {
        var request = Request(stored);

        Assert.Equal(new Failure(ErrorCode.NotAllowed).Code, request.Accept(Sender, ChatId, Now).Failure?.Code);
        Assert.Equal(ErrorCode.NotAllowed, request.Decline(Sender, Now).Failure?.Code);
        Assert.Equal(ErrorCode.NotAllowed, request.Cancel(Recipient, Now).Failure?.Code);
        Assert.Null(request.Accept(Sender, ChatId, Now).Failure?.Status);
        Assert.Equal(ErrorCode.NotFound, request.Accept("stranger", ChatId, Now).Failure?.Code);
    }

    private static ChatRequest Request(RequestStatus status) => Create(Recipient, "Long enough text").Value! with
    {
        Status = status,
        ConversationId = status == RequestStatus.Accepted ? ChatId : null,
    };

    private static Result<ChatRequest> Create(string? recipientId, string? intro) =>
        ChatRequest.Create(Sender, new ChatRequestDraft { RecipientId = recipientId, Intro = intro }, Now);

    private static IEnumerable<string> Errors(Result<ChatRequest> result) => result.Failure!.Fields.Select(error => $"{error.Field}:{error.Reason}");

    private static void AssertAnswer(Result<ChatRequest> result, RequestStatus expected, RequestStatus? failure)
    {
        Assert.Equal(failure is null ? expected : null, result.Value?.Status);
        Assert.Equal(failure, result.Failure?.Status);
        Assert.Equal(failure is null ? null : ErrorCode.NoLongerActive, result.Failure?.Code);
    }
}
