using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.UnitTests;

public sealed class NewMessageTests
{
    private const string Id = "0198b0a0-0000-7000-8000-000000000001";
    private static readonly DateTimeOffset Now = new(2027, 1, 1, 12, 0, 0, TimeSpan.Zero);

    [Theory]
    [InlineData(" Hi \n", "Hi")]
    [InlineData("a\r\nb\tc", "a\r\nb\tc")]
    [InlineData("<script>alert(1)</script>", "<script>alert(1)</script>")]
    public void Text_loses_only_the_spaces_around_it(string body, string expected)
    {
        Assert.Equal(expected, Create(body).Value?.Body);
    }

    [Theory]
    [InlineData(1, null)]
    [InlineData(2000, null)]
    [InlineData(2001, FieldErrorReason.TooLong)]
    public void Length_counts_an_emoji_as_one_character(int length, FieldErrorReason? expected)
    {
        var result = Create($"  {string.Concat(Enumerable.Repeat("😀", length))}  ");

        Assert.Equal(expected, result.Failure?.Fields.Single().Reason);
    }

    [Theory]
    [InlineData(null, FieldErrorReason.Required)]
    [InlineData("\u200b", FieldErrorReason.Required)]
    [InlineData("a\0b", FieldErrorReason.NotSupported)]
    [InlineData("a\u202eb", FieldErrorReason.NotSupported)]
    public void Empty_and_harmful_text_is_rejected(string? body, FieldErrorReason expected)
    {
        Assert.Equal([new FieldError("Body", expected)], Create(body).Failure?.Fields);
    }

    [Theory]
    [InlineData("{0198b0a0-0000-7000-8000-000000000001}")]
    [InlineData("0198b0a0000070008000000000000001")]
    public void Id_has_one_form(string id)
    {
        var result = NewMessage.Create("anna", new MessageDraft { ConversationId = Id, ClientMessageId = id, Body = "Hi" });

        Assert.Equal([new FieldError("ClientMessageId", FieldErrorReason.NotSupported)], result.Failure?.Fields);
        Assert.Equal(Guid.Empty, NewMessage.Create("anna", new MessageDraft { ConversationId = id, ClientMessageId = Id, Body = "Hi" }).Value?.ConversationId);
    }

    [Theory]
    [InlineData(null, 0)]
    [InlineData(-5, 0)]
    [InlineData(5, 5)]
    public void Time_is_now_but_never_before_the_last_message(int? lastSeconds, int expectedSeconds)
    {
        var last = lastSeconds is { } seconds ? Now.AddSeconds(seconds) : (DateTimeOffset?)null;

        var message = Create("Hi").Value!.PlaceAfter(7, last, Now.AddTicks(9));

        Assert.Equal((8, Now.AddSeconds(expectedSeconds)), (message.Seq, message.CreatedAt));
        Assert.Equal(("anna", "Hi", Guid.Parse(Id)), (message.SenderId, message.Body, message.ClientMessageId));
    }

    private static Result<NewMessage> Create(string? body) =>
        NewMessage.Create("anna", new MessageDraft { ConversationId = Id, ClientMessageId = Id, Body = body });
}
