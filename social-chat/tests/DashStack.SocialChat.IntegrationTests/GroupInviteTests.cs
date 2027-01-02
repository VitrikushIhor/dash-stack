using System.Net;
using System.Text.Json.Nodes;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class GroupInviteTests(PostgresServer server, CoreApi coreApi)
    : GroupTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    private static readonly TimeSpan Life = TimeSpan.FromDays(14);

    [Fact]
    public async Task Invited_person_sees_the_name_the_owner_and_the_members_before_joining()
    {
        await SaveFriendsAsync("anna", "ben", "carl");
        await SaveAsync("ben", isDiscoverable: false);
        var group = await CreateWithAsync("anna", "ben");
        await InviteAsync("anna", group, "carl");

        var page = (await CallAsync("carl", HttpMethod.Get, MyInvites)).Body!;
        var invite = Assert.Single(page["items"]!.AsArray())!.AsObject();

        Assert.Equal(["expiresAt", "id", "inviter", "members", "sentAt", "title"], invite.Select(property => property.Key).Order(StringComparer.Ordinal));
        Assert.Equal((Title, "Name of anna"), ((string?)invite["title"], (string?)invite["inviter"]!["displayName"]));
        Assert.Equal(["anna OWNER Name of anna", "ben MEMBER Name of ben"], invite["members"]!.AsArray().Select(member => $"{member!["userId"]} {member["role"]} {member["person"]!["displayName"]}"));
        Assert.Equal(["avatarKey", "displayName", "nativeLanguages", "userId"], invite["members"]![1]!["person"]!.AsObject().Select(property => property.Key).Order(StringComparer.Ordinal));
        Assert.Equal(Life, (DateTimeOffset)invite["expiresAt"]! - (DateTimeOffset)invite["sentAt"]!);
        Assert.Equal((1, null), ((int)page["totalCount"]!, (string?)page["nextCursor"]));
        AssertFails(await PartnerAsync("carl", "ben"), HttpStatusCode.NotFound, "NOT_FOUND");
    }

    [Fact]
    public async Task Owner_sees_open_invites_with_the_end_and_not_the_state()
    {
        await SaveFriendsAsync("anna", "ben", "carl", "dora");
        var group = await CreateAsync("anna", "carl", "dora");
        await JoinAsync("dora", group);

        var answer = await InviteAsync("anna", group, "ben");

        Assert.Equal(HttpStatusCode.OK, answer.Status);
        Assert.Equal(answer.ToString(), (await SentAsync("anna", group)).ToString());
        Assert.Equal(["carl", "ben"], await InvitedAsync("anna", group));
        Assert.All(answer.Body!["items"]!.AsArray(), invite =>
        {
            Assert.Equal(["expiresAt", "id", "person", "sentAt"], invite!.AsObject().Select(property => property.Key).Order(StringComparer.Ordinal));
            Assert.Equal(Life, (DateTimeOffset)invite["expiresAt"]! - (DateTimeOffset)invite["sentAt"]!);
        });
    }

    [Fact]
    public async Task Repeating_an_invite_changes_nothing_and_does_not_count()
    {
        await SaveFriendsAsync("anna", "ben", "carl");
        var group = await CreateAsync("anna", "ben", "carl");
        await JoinAsync("ben", group);
        var before = (await SentAsync("anna", group)).ToString();

        var again = await InviteAsync("anna", group, "ben", "carl");

        Assert.Equal(before, again.ToString());
        Assert.Equal((2, 3), (await CountAsync("group_invites"), await CountAsync("group_actions")));
    }

    [Fact]
    public async Task Accepting_again_returns_the_same_group_until_the_person_is_gone()
    {
        await SaveFriendsAsync("anna", "ben");
        var group = await CreateAsync("anna", "ben");
        var invite = await InviteIdAsync("ben", group);

        var first = await AnswerAsync("ben", invite, "accept");
        var second = await AnswerAsync("ben", invite, "accept");

        Assert.Equal($$"""200 {"conversationId":"{{group}}"}""", first.ToString());
        Assert.Equal(first.ToString(), second.ToString());
        Assert.Equal("anna OWNER, ben MEMBER", await DescribeMembersAsync("ben", group));
        AssertFails(await AnswerAsync("ben", invite, "decline"), HttpStatusCode.Conflict, "NO_LONGER_ACTIVE", state: "ACCEPTED");

        await RemoveAsync("anna", group, "ben");
        AssertFails(await AnswerAsync("ben", invite, "accept"), HttpStatusCode.Conflict, "NO_LONGER_ACTIVE", state: "ACCEPTED");
        Assert.Equal("anna OWNER", await DescribeMembersAsync("anna", group));

        await InviteAsync("anna", group, "ben");
        await JoinAsync("ben", group);
        Assert.Equal("anna OWNER, ben MEMBER", await DescribeMembersAsync("anna", group));
    }

    [Fact]
    public async Task Declined_invite_is_over_for_the_invited_person()
    {
        await SaveFriendsAsync("anna", "ben");
        var invite = await InviteIdAsync("ben", await CreateAsync("anna", "ben"));

        Assert.Equal(HttpStatusCode.NoContent, (await AnswerAsync("ben", invite, "decline")).Status);
        Assert.Equal(HttpStatusCode.NoContent, (await AnswerAsync("ben", invite, "decline")).Status);

        AssertFails(await AnswerAsync("ben", invite, "accept"), HttpStatusCode.Conflict, "NO_LONGER_ACTIVE", state: "DECLINED");
        Assert.Empty((await CallAsync("ben", HttpMethod.Get, MyInvites)).Ids);
        Assert.Equal(0, await OpenInvitesAsync("ben"));
    }

    [Fact]
    public async Task Invite_ends_exactly_after_14_days()
    {
        var time = new StoppedTime(DateTimeOffset.UtcNow);
        await using var api = await StartAsync(Settings, time);
        await SaveFriendsAsync("anna", "ben", "carl");
        var created = await CallAsync(api, "anna", HttpMethod.Post, Groups, CreateBody(Title, "ben", "carl"));
        var group = created.Text("conversationId")!;
        var (ben, carl) = (await InviteIdAsync("ben", group), await InviteIdAsync("carl", group));

        time.Advance(Life - TimeSpan.FromMilliseconds(1));
        Assert.Equal(2, await CountSentAsync());
        Assert.Equal(1, await CountMineAsync("carl"));
        Assert.Equal(HttpStatusCode.OK, (await CallAsync(api, "ben", HttpMethod.Post, $"{MyInvites}/{ben}/accept")).Status);

        time.Advance(TimeSpan.FromMilliseconds(1));
        Assert.Equal(0, await CountSentAsync());
        Assert.Equal(0, await CountMineAsync("carl"));
        foreach (var answer in new[] { "accept", "decline" })
        {
            AssertFails(await CallAsync(api, "carl", HttpMethod.Post, $"{MyInvites}/{carl}/{answer}"), HttpStatusCode.Conflict, "NO_LONGER_ACTIVE", state: "EXPIRED");
        }

        var again = await CallAsync(api, "anna", HttpMethod.Post, $"{Groups}/{group}/invites", new JsonObject { ["inviteeIds"] = new JsonArray("carl") });
        Assert.Equal(HttpStatusCode.OK, again.Status);
        Assert.Equal("EXPIRED", await ExecuteAsync($"SELECT status FROM group_invites WHERE id = '{carl}'"));
        Assert.Equal(1, await CountMineAsync("carl"));

        async Task<int> CountSentAsync() => (await CallAsync(api, "anna", HttpMethod.Get, $"{Groups}/{group}/invites")).Ids.Count;

        async Task<int> CountMineAsync(string user)
        {
            var list = await CallAsync(api, user, HttpMethod.Get, MyInvites);
            var counters = await CallAsync(api, user, HttpMethod.Get, "/v1/me/counters");
            Assert.Equal((list.Ids.Count, list.Ids.Count), ((int)list.Body!["totalCount"]!, (int)counters.Body!["openGroupInvites"]!));
            return list.Ids.Count;
        }
    }

    [Fact]
    public async Task Invite_of_another_person_looks_like_an_unknown_one()
    {
        await SaveFriendsAsync("anna", "ben");
        await SavePeopleAsync("carl");
        var invite = await InviteIdAsync("ben", await CreateAsync("anna", "ben"));

        foreach (var answer in new[] { "accept", "decline" })
        {
            var unknown = await AnswerAsync("carl", UnknownId, answer);
            AssertFails(unknown, HttpStatusCode.NotFound, "NOT_FOUND");
            Assert.Equal(unknown.ToString(), (await AnswerAsync("carl", invite, answer)).ToString());
            Assert.Equal(unknown.ToString(), (await AnswerAsync("anna", invite, answer)).ToString());
            Assert.Equal(unknown.ToString(), (await AnswerAsync("carl", "not-an-id", answer)).ToString());
        }
    }

    [Fact]
    public async Task My_invites_come_in_pages_with_a_constant_number_of_queries()
    {
        await SavePeopleAsync("ben");
        string[] owners = [.. Enumerable.Range(1, 41).Select(number => $"owner-{number}")];
        var expected = new List<string>();
        foreach (var owner in owners)
        {
            await SaveFriendsAsync(owner);
            await StoreChatsAsync(owner, "ben");
            expected.Insert(0, await InviteIdAsync("ben", await CreateAsync(owner, "ben")));
        }

        var counts = new List<int>();
        var found = new List<string>();
        string? cursor = null;
        // The first cursor of an instance also reads the encryption keys.
        await CallAsync("ben", HttpMethod.Get, MyInvites);
        do
        {
            Api.Logs.Clear();
            var page = await CallAsync("ben", HttpMethod.Get, $"{MyInvites}?cursor={cursor}");
            counts.Add(CountQueries());
            Assert.Equal(41, (int)page.Body!["totalCount"]!);
            found.AddRange(page.Ids);
            cursor = page.Text("nextCursor");
        }
        while (cursor is not null);

        Assert.Equal(expected, found);
        Assert.Equal([4, 4, 4], counts);
        Assert.Equal(41, await OpenInvitesAsync("ben"));
        var first = (await CallAsync("ben", HttpMethod.Get, MyInvites)).Text("nextCursor");
        Assert.Equal(["cursor:NOT_SUPPORTED"], Errors(await CallAsync("owner-1", HttpMethod.Get, $"{MyInvites}?cursor={first}")));
        Assert.Equal(["cursor:NOT_SUPPORTED"], Errors(await CallAsync("ben", HttpMethod.Get, $"{MyInvites}?cursor=wrong")));
        Assert.Equal(["cursor:TOO_MANY"], Errors(await CallAsync("ben", HttpMethod.Get, $"{MyInvites}?cursor={first}&cursor={first}")));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task New_member_sees_messages_only_from_now_on_and_a_repeat_returns_no_old_one(bool isAboveTheLimit)
    {
        await SaveFriendsAsync("anna", "ben");
        var group = await CreateWithAsync("anna", "ben");
        await using var limited = await StartAsync(new() { ["Limits:MessagesPerTenSeconds"] = "1" });
        await using var before = await OpenTabAsync("ben", isAboveTheLimit ? limited : null);
        var id = ChatTab.NewId();
        var old = await before.WriteAsync(group, "Before leaving", id);
        await AddMessagesAsync(group, "anna", 2);
        Assert.Equal((string?)old["id"], (string?)(await before.SendAsync(group, "Before leaving", id))["message"]!["id"]);

        await LeaveAsync("ben", group);
        Assert.Equal("NOT_FOUND", await CodeOfRepeatAsync(whenAbove: "RATE_LIMITED"));
        await AddMessagesAsync(group, "anna", 1);
        await InviteAsync("anna", group, "ben");
        await JoinAsync("ben", group);

        // Anna created the group, Ben joined, wrote, Anna wrote two, Ben left, and Anna wrote one more.
        Assert.Equal(7L, await ExecuteAsync($"SELECT joined_seq FROM conversation_members WHERE conversation_id = '{group}' AND user_id = 'ben'"));
        var joined = Assert.Single((await HistoryAsync("ben", group))["items"]!.AsArray())!;
        Assert.Equal((8, "JOINED", "ben"), ((int)joined["seq"]!, (string?)joined["event"], (string?)joined["senderId"]));
        Assert.True(JsonNode.DeepEquals(joined, (await ChatAsync("ben", group))["lastMessage"]));
        Assert.Equal((0, 7), ((int)(await ChatAsync("ben", group))["unreadCount"]!, (int)(await ChatAsync("ben", group))["lastReadSeq"]!));
        Assert.Equal("VALIDATION_FAILED", await CodeOfRepeatAsync(whenAbove: "RATE_LIMITED"));
        Assert.Equal(8, await CountAsync($"messages WHERE conversation_id = '{group}'"));

        await using var after = await OpenTabAsync("ben");
        var message = await after.WriteAsync(group, "After joining again");
        Assert.Equal(9, (int)message["seq"]!);
        Assert.Equal([(string)joined["id"]!, (string)message["id"]!], (await HistoryAsync("ben", group))["items"]!.AsArray().Select(message => (string)message!["id"]!));

        // Where the limit is reached, the wrong ID is never looked at.
        async Task<string?> CodeOfRepeatAsync(string whenAbove)
        {
            var reply = await before.SendAsync(group, "Before leaving", id);
            Assert.Null(reply["message"]);
            var code = (string?)reply["error"]!["code"];
            if (isAboveTheLimit)
            {
                Assert.Equal(whenAbove, code);
                return (await ExecuteAsync($"SELECT count(*) FROM conversation_members WHERE conversation_id = '{group}' AND user_id = 'ben'")) is 1L ? "VALIDATION_FAILED" : "NOT_FOUND";
            }

            if (code == "VALIDATION_FAILED")
            {
                Assert.Equal("""[{"field":"clientMessageId","reason":"DUPLICATE"}]""", reply["error"]!["errors"]!.ToJsonString());
            }

            return code;
        }
    }

    [Fact]
    public async Task Removed_person_loses_every_access_at_once()
    {
        await SaveFriendsAsync("anna", "ben");
        var group = await CreateWithAsync("anna", "ben");
        await using var ben = await OpenTabAsync("ben");
        await ben.WriteAsync(group, "Hello");
        await RemoveAsync("anna", group, "ben");

        foreach (var address in new[] { $"/v1/conversations/{group}", $"/v1/conversations/{group}/messages", $"/v1/conversations/{group}/messages?afterSeq=0", $"{Groups}/{group}/members", $"{Groups}/{group}/invites" })
        {
            AssertFails(await CallAsync("ben", HttpMethod.Get, address), HttpStatusCode.NotFound, "NOT_FOUND");
        }

        Assert.Equal("NOT_FOUND", (string?)(await ben.SendAsync(group, "Still here?", ChatTab.NewId()))["error"]!["code"]);
        Assert.Equal("NOT_FOUND", (string?)(await ben.MarkAsync(group, 1))["error"]!["code"]);
        Assert.Empty((await CallAsync("ben", HttpMethod.Get, "/v1/conversations?kind=GROUP")).Ids);
        Assert.Equal("REMOVED", (string?)(await ChatAsync("anna", group))["lastMessage"]!["event"]);
    }

    private async Task<int> OpenInvitesAsync(string userId) =>
        (int)(await CallAsync(userId, HttpMethod.Get, "/v1/me/counters")).Body!["openGroupInvites"]!;

    private async Task<JsonNode> ChatAsync(string userId, string group) => (await CallAsync(userId, HttpMethod.Get, $"/v1/conversations/{group}")).Body!;
}
