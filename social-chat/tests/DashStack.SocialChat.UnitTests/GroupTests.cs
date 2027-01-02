using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Groups;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.UnitTests;

public sealed class GroupTests
{
    private static readonly DateTimeOffset Now = new(2027, 3, 1, 12, 0, 0, TimeSpan.Zero);
    private static readonly GroupLimits Limits = new(PeoplePerGroup: 50, GroupsPerDay: 5, InvitesPerDay: 30);

    public static TheoryData<string?, FieldErrorReason?> Titles => new()
    {
        { null, FieldErrorReason.Required },
        { " \n ", FieldErrorReason.Required },
        { "\u200B\u200B\u200B", FieldErrorReason.Required },
        { "ab", FieldErrorReason.TooShort },
        { "  ab  ", FieldErrorReason.TooShort },
        { "😀😀", FieldErrorReason.TooShort },
        { "abc", null },
        { "😀😀😀", null },
        { $"  {new string('a', 60)}  ", null },
        { new string('a', 61), FieldErrorReason.TooLong },
        { "Film\nclub", FieldErrorReason.NotSupported },
        { "Film \u202E club", FieldErrorReason.NotSupported },
    };

    [Theory]
    [MemberData(nameof(Titles))]
    public void Name_has_3_to_60_code_points_in_one_line(string? text, FieldErrorReason? expected)
    {
        var title = GroupTitle.Read(text, out var error);

        Assert.Equal(expected, error);
        Assert.Equal(text?.Trim() ?? "", title);
    }

    [Theory]
    [InlineData(30, null)]
    [InlineData(31, FieldErrorReason.TooMany)]
    [InlineData(0, FieldErrorReason.Required)]
    public void One_call_has_1_to_30_people(int count, FieldErrorReason? expected)
    {
        Assert.Equal(expected, InviteeList.Check([.. Enumerable.Range(1, count).Select(number => $"person-{number}")], "anna", Limits));
    }

    [Fact]
    public void One_call_never_has_more_people_than_a_group_has_places()
    {
        Assert.Equal(9, (Limits with { PeoplePerGroup = 10 }).InvitesPerCall);
    }

    [Theory]
    [InlineData(FieldErrorReason.Required, "ben", null)]
    [InlineData(FieldErrorReason.Required, " ")]
    [InlineData(FieldErrorReason.NotSupported, "ben", "anna")]
    [InlineData(FieldErrorReason.NotSupported, "be\0n")]
    [InlineData(FieldErrorReason.Duplicate, "ben", "carl", "ben")]
    public void Wrong_people_have_a_reason(FieldErrorReason expected, params string?[] userIds)
    {
        Assert.Equal(expected, InviteeList.Check(userIds, "anna", Limits));
    }

    [Fact]
    public void New_member_starts_after_the_last_message_and_joins_later_than_everyone_else()
    {
        var group = Group.Create("anna", "Film club", Now) with { LastSeq = 7 };

        var members = group.Join("ben", Now.AddHours(1)).Join("carl", Now).Join("dora", Now.AddHours(1)).Members;

        Assert.Equal([0L, 7L, 8L, 9L], members.Select(member => member.JoinedSeq));
        Assert.Equal(members.Select(member => member.JoinedAt).Distinct().Order(), members.Select(member => member.JoinedAt));
        Assert.Equal(["anna", "ben", "carl", "dora"], members.Select(member => member.UserId));
    }

    [Fact]
    public void Oldest_member_becomes_the_owner_only_when_the_owner_goes()
    {
        var group = Group.Create("anna", "Film club", Now).Join("ben", Now).Join("carl", Now);

        Assert.Equal("anna", group.Remove("anna", "ben", Now).Owner?.UserId);
        Assert.Equal("ben", group.Remove("anna", "anna", Now).Owner?.UserId);
        Assert.Equal(MemberRole.Member, group.Remove("anna", "anna", Now).Members[1].Role);
        Assert.Empty(group.Remove("anna", "anna", Now).Remove("ben", "ben", Now).Remove("carl", "carl", Now).Members);
    }

    [Fact]
    public void Every_change_says_what_happened_with_its_own_place_and_in_this_order()
    {
        var group = Group.Create("anna", "Film club", Now)
            .Join("ben", Now)
            .Join("carl", Now)
            .Rename("anna", "Book club", Now)
            .Remove("anna", "carl", Now)
            .Join("dora", Now)
            .Remove("dora", "dora", Now)
            .Join("emma", Now)
            .Remove("anna", "anna", Now);

        Assert.Equal(
            [
                "1 Created anna  ",
                "2 Joined ben  ",
                "3 Joined carl  ",
                "4 Renamed anna  Book club",
                "5 Removed anna carl ",
                "6 Joined dora  ",
                "7 Left dora  ",
                "8 Joined emma  ",
                "9 Left anna  ",
                "10 OwnerChanged anna ben ",
            ],
            group.NewMessages.Select(message => $"{message.Seq} {message.Event} {message.ActorId} {message.SubjectId} {message.Title}"));
        Assert.Equal(("Book club", 10L), (group.Title, group.LastSeq));
    }

    [Fact]
    public void Last_person_who_leaves_says_nothing()
    {
        var group = Stored(Group.Create("anna", "Film club", Now));

        var after = group.Remove("anna", "anna", Now);

        Assert.Equal((0, 0, 1L), (after.Members.Count, after.NewMessages.Count, after.LastSeq));
    }

    [Fact]
    public void Time_of_a_system_message_is_never_before_the_last_message()
    {
        var group = Stored(Group.Create("anna", "Film club", Now));

        Assert.Equal(Now, group.Join("ben", Now.AddSeconds(-5)).LastMessageAt);
        Assert.Equal(Now.AddSeconds(5), group.Join("ben", Now.AddSeconds(5).AddTicks(9)).NewMessages[0].CreatedAt);
    }

    [Theory]
    [InlineData("anna", "ben", null)]
    [InlineData("anna", "anna", null)]
    [InlineData("ben", "ben", null)]
    [InlineData("ben", "carl", ErrorCode.NotAllowed)]
    [InlineData("ben", "nobody", ErrorCode.NotAllowed)]
    [InlineData("anna", "nobody", ErrorCode.NotFound)]
    [InlineData("nobody", "anna", ErrorCode.NotFound)]
    [InlineData("nobody", "nobody", ErrorCode.NotFound)]
    public void Only_the_owner_removes_other_people(string actorId, string userId, ErrorCode? expected)
    {
        var group = Group.Create("anna", "Film club", Now).Join("ben", Now).Join("carl", Now);

        Assert.Equal(expected, group.CheckRemoval(actorId, userId)?.Code);
    }

    [Theory]
    [InlineData(3, null)]
    [InlineData(2, ErrorCode.GroupFull)]
    public void Only_a_group_with_a_place_can_be_joined(int maxPeople, ErrorCode? expected)
    {
        var group = Group.Create("anna", "Film club", Now).Join("ben", Now);

        Assert.Equal(expected, Invite(group).Accept(group, maxPeople, Now).Failure?.Code);
    }

    [Fact]
    public void Invite_can_be_answered_until_14_days_are_over()
    {
        var group = Group.Create("anna", "Film club", Now);
        var invite = Invite(group);
        var end = Now.AddDays(14);

        Assert.Equal(RequestStatus.Accepted, invite.Accept(group, 50, end.AddMicroseconds(-1)).Value!.Status);
        Assert.Equal(RequestStatus.Declined, invite.Decline(end.AddMicroseconds(-1)).Value!.Status);
        Assert.Equal(new Failure(ErrorCode.NoLongerActive) { Status = RequestStatus.Expired }, invite.Accept(group, 50, end).Failure);
        Assert.Equal(new Failure(ErrorCode.NoLongerActive) { Status = RequestStatus.Expired }, invite.Decline(end).Failure);
    }

    /// <summary>As it is read from the database.</summary>
    private static Group Stored(Group group) => new(group.Id, group.Title, group.LastSeq, group.LastMessageAt, group.Members);

    private static GroupInvite Invite(Group group) => GroupInvite.Create(group.Id, "anna", "carl", Now);
}
