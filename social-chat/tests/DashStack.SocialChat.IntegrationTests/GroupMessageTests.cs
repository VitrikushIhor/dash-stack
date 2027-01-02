using System.Net;
using System.Text.Json.Nodes;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class GroupMessageTests(PostgresServer server, CoreApi coreApi)
    : GroupTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    private protected override Dictionary<string, string>? Settings => new(base.Settings!) { ["Limits:GroupInvitesPerDay"] = "1000" };

    [Fact]
    public async Task Text_reaches_every_tab_of_every_member_once_and_nobody_else()
    {
        await SaveFriendsAsync("anna", "ben", "carl", "invited", "former");
        await SavePeopleAsync("stranger");
        var group = await CreateWithAsync("anna", "ben", "carl", "former");
        await InviteAsync("anna", group, "invited");
        await RemoveAsync("anna", group, "former");
        await using var second = await StartAsync(Settings);
        await using var anna = await OpenTabAsync("anna");
        await using var ben1 = await OpenTabAsync("ben");
        await using var ben2 = await OpenTabAsync("ben");
        await using var carl = await OpenTabAsync("carl");
        ChatTab[] others = [await OpenTabAsync("invited"), await OpenTabAsync("former"), await OpenTabAsync("stranger")];
        var id = ChatTab.NewId();

        var first = await ben1.WriteAsync(group, " Hello ", id);
        var repeat = await ben2.WriteAsync(group, "Changed", id);
        await using var elsewhere = await OpenTabAsync("ben", second);
        var fromSecond = await elsewhere.WriteAsync(group, "Changed", id);
        var ofCarl = await carl.WriteAsync(group, "Same ID", id);

        Assert.Equal(("TEXT", "ben", "Hello", id), ((string?)first["kind"], (string?)first["senderId"], (string?)first["body"], (string?)first["clientMessageId"]));
        Assert.True(first["event"] is null && first["subjectId"] is null);
        Assert.True(JsonNode.DeepEquals(first, repeat) && JsonNode.DeepEquals(first, fromSecond));
        Assert.Equal((long)first["seq"]! + 1, (long)ofCarl["seq"]!);
        foreach (var tab in new[] { anna, ben1, ben2, carl })
        {
            await WaitAsync(() => tab.Received.Count >= 2);
            Assert.Equal(["Hello", "Same ID"], tab.Received.Select(Describe));
            Assert.True(JsonNode.DeepEquals(first, tab.Received.First()));
        }

        foreach (var tab in others)
        {
            Assert.Equal("NOT_FOUND", (string?)(await tab.SendAsync(group, "Hello", id))["error"]!["code"]);
            Assert.Empty(tab.Received);
        }

        await DisposeAsync(others);
    }

    [Fact]
    public async Task Group_says_everything_that_happened_in_the_order_it_happened()
    {
        await SaveFriendsAsync("anna", "ben", "carl", "dora");
        await using var anna = await OpenTabAsync("anna");
        await using var ben = await OpenTabAsync("ben");
        var group = await CreateAsync("anna", "ben", "carl", "dora");
        await JoinAsync("ben", group);
        await JoinAsync("carl", group);
        await JoinAsync("dora", group);
        await RenameAsync("anna", group, " Book club ");
        await RemoveAsync("anna", group, "carl");
        await ben.WriteAsync(group, "Bye, Carl");
        await LeaveAsync("anna", group);
        await LeaveAsync("dora", group);

        string[] expected =
        [
            "CREATED anna", "JOINED ben", "JOINED carl", "JOINED dora", "RENAMED anna Book club", "REMOVED anna carl", "Bye, Carl",
            "LEFT anna", "OWNER_CHANGED anna ben", "LEFT dora",
        ];
        var history = (await HistoryAsync("ben", group))["items"]!.AsArray();
        Assert.Equal(expected[1..], history.Select(Describe));
        Assert.Equal(Enumerable.Range(2, 9), history.Select(message => (int)message!["seq"]!));
        await WaitAsync(() => ben.Received.Count == 9 && anna.Received.Count == 7);
        Assert.Equal(expected[..7], anna.Received.Select(Describe));
        Assert.True(JsonNode.DeepEquals(history, new JsonArray([.. ben.Received.Select(message => message.DeepClone())])));
        Assert.All(history.Where(message => (string?)message!["kind"] == "SYSTEM"), message => Assert.Null(message!["clientMessageId"]));
        Assert.Equal("ben OWNER", await DescribeMembersAsync("ben", group));

        var chat = (await CallAsync("ben", HttpMethod.Get, $"/v1/conversations/{group}")).Body!;
        Assert.True(JsonNode.DeepEquals(history[^1], chat["lastMessage"]));
        Assert.Equal((string?)history[^1]!["createdAt"], (string?)chat["updatedAt"]);
        Assert.Equal(10L, await ExecuteAsync($"SELECT last_seq FROM conversations WHERE id = '{group}'"));
    }

    [Fact]
    public async Task Change_that_did_not_happen_says_nothing()
    {
        await SaveFriendsAsync("anna", "ben", "carl", "dora");
        await SavePeopleAsync("stranger");
        var group = await CreateWithAsync("anna", "ben");
        await using var anna = await OpenTabAsync("anna");

        await InviteAsync("anna", group, "carl", "dora");
        await InviteAsync("anna", group, "carl");
        await AnswerAsync("ben", await InviteIdAsync("ben", group), "accept");
        await AnswerAsync("carl", await InviteIdAsync("carl", group), "decline");
        await RenameAsync("anna", group, Title);
        await RenameAsync("anna", group, $" {Title} ");
        await RenameAsync("anna", group, "a");
        await RenameAsync("ben", group, "Mine now");
        await RemoveAsync("ben", group, "anna");
        await RemoveAsync("anna", group, "stranger");
        await RemoveAsync("stranger", group, "ben");
        await anna.WriteAsync(group, "Only this");

        Assert.Equal(["CREATED anna", "JOINED ben", "Only this"], await DescribeHistoryAsync("anna", group));
        await WaitAsync(() => !anna.Received.IsEmpty);
        Assert.Equal(["Only this"], anna.Received.Select(Describe));
    }

    [Fact]
    public async Task Last_member_who_leaves_says_nothing_because_the_group_is_gone()
    {
        await SaveFriendsAsync("anna", "ben");
        var group = await CreateAsync("anna", "ben");
        await using var anna = await OpenTabAsync("anna");

        await LeaveAsync("anna", group);
        await WaitAsync(() => !anna.Groups.IsEmpty);

        Assert.Empty(anna.Received);
        Assert.Equal(0, await CountAsync("messages"));
    }

    [Fact]
    public async Task System_messages_never_count_as_unread()
    {
        await SaveFriendsAsync("anna", "ben", "carl");
        var group = await CreateWithAsync("anna", "ben", "carl");
        await RenameAsync("anna", group, "Book club");
        await RemoveAsync("anna", group, "carl");
        Assert.Equal((0, 0), (await UnreadAsync("ben", group), await TotalAsync("ben")));
        await using var anna = await OpenTabAsync("anna");

        await anna.WriteAsync(group, "First");
        await RenameAsync("anna", group, "Film club");
        await anna.WriteAsync(group, "Second");
        await LeaveAsync("anna", group);

        Assert.Equal((2, 2), (await UnreadAsync("ben", group), await TotalAsync("ben")));
        await using var ben = await OpenTabAsync("ben");
        Assert.Equal(10, await ben.ReadAsync(group, 1000));
        Assert.Equal((0, 0), (await UnreadAsync("ben", group), await TotalAsync("ben")));
    }

    [Fact]
    public async Task Group_that_I_joined_is_at_the_top_of_my_list()
    {
        await SaveFriendsAsync("anna", "ben");
        var group = await CreateAsync("anna", "ben");
        await ExecuteAsync($"UPDATE conversations SET created_at = now() - interval '5 days', last_message_at = now() - interval '5 days' WHERE id = '{group}'");
        foreach (var number in Enumerable.Range(1, 21))
        {
            var other = await StoreGroupAsync($"Group {number}", ("ben", 0));
            await AddMessagesAsync(other, "ben", 1);
        }

        await JoinAsync("ben", group);

        var first = (await CallAsync("ben", HttpMethod.Get, "/v1/conversations")).Body!["items"]![0]!;
        Assert.Equal((group, "JOINED ben"), ((string?)first["id"], Describe(first["lastMessage"])));
    }

    [Fact]
    public async Task New_member_finds_nothing_older_through_any_parameter()
    {
        await SaveFriendsAsync("anna", "former", "ben");
        var group = await CreateWithAsync("anna", "former");
        await AddMessagesAsync(group, "former", 5);
        await RenameAsync("anna", group, "Secret club");
        await LeaveAsync("former", group);
        await InviteAsync("anna", group, "ben");

        await JoinAsync("ben", group);

        foreach (var query in new[] { "", "afterSeq=0", "afterSeq=3", "beforeSeq=100", "beforeSeq=11" })
        {
            var page = await HistoryAsync("ben", group, query);
            Assert.Equal("JOINED ben", Describe(Assert.Single(page["items"]!.AsArray())));
            Assert.Equal(["ben"], People(page).Keys);
            Assert.Equal((false, 0), ((bool)page["hasMore"]!, page["readCounts"]!.AsArray().Count));
        }

        Assert.Empty(await DescribeHistoryAsync("ben", group, "beforeSeq=10"));
        var chat = (await CallAsync("ben", HttpMethod.Get, $"/v1/conversations/{group}")).Body!;
        Assert.Equal("JOINED ben", Describe(chat["lastMessage"]));
        Assert.DoesNotContain("former", chat.ToJsonString(), StringComparison.Ordinal);
        Assert.Equal((0, 9), ((int)chat["unreadCount"]!, (int)chat["lastReadSeq"]!));
    }

    [Fact]
    public async Task Everyone_in_the_messages_has_a_name_also_after_leaving()
    {
        await SaveFriendsAsync("anna", "ben", "left", "removed", "deleted", "silent");
        var group = await CreateWithAsync("anna", "ben", "left", "removed", "deleted", "silent");
        await AddMessagesAsync(group, "left", 2);
        await LeaveAsync("left", group);
        await RemoveAsync("anna", group, "removed");
        await LeaveAsync("deleted", group);
        await SaveAsync("removed", isDiscoverable: false);
        await ExecuteAsync("DELETE FROM profiles WHERE user_id = 'deleted'");

        var people = People(await HistoryAsync("ben", group));
        Assert.Equal(["anna", "ben", "deleted", "left", "removed", "silent"], people.Keys.Order(StringComparer.Ordinal));
        Assert.Null(people["deleted"]);
        Assert.Equal("""{"userId":"removed","displayName":"Name of removed","avatarKey":null,"nativeLanguages":["en"]}""", people["removed"]!.ToJsonString());
        Assert.Equal("Name of left", (string?)people["left"]!["displayName"]);

        var page = await HistoryAsync("ben", group, "afterSeq=9");
        Assert.Equal(["REMOVED anna removed", "LEFT deleted"], page["items"]!.AsArray().Select(Describe));
        Assert.Equal(["anna", "removed", "deleted"], People(page).Keys);
        var chat = (await CallAsync("ben", HttpMethod.Get, $"/v1/conversations/{group}")).Body!;
        Assert.Equal("""[{"userId":"deleted","person":null}]""", chat["group"]!["lastMessagePeople"]!.ToJsonString());
        var listed = (await CallAsync("ben", HttpMethod.Get, "/v1/conversations?kind=GROUP")).Body!["items"]![0];
        Assert.True(JsonNode.DeepEquals(chat, listed));
    }

    [Fact]
    public async Task Person_whom_the_app_does_not_know_yet_has_a_name_in_the_page_that_starts_before_the_event()
    {
        await SaveFriendsAsync("anna", "ben", "carl");
        var group = await CreateWithAsync("anna", "ben");
        await using var ben = await OpenTabAsync("ben");
        await InviteAsync("anna", group, "carl");
        await JoinAsync("carl", group);
        await RemoveAsync("anna", group, "carl");
        await WaitAsync(() => ben.Received.Count == 2);

        foreach (var message in ben.Received)
        {
            var page = await HistoryAsync("ben", group, $"afterSeq={(long)message["seq"]! - 1}");
            Assert.True(JsonNode.DeepEquals(message, page["items"]![0]));
            Assert.Equal("Name of carl", (string?)People(page)["carl"]!["displayName"]);
        }
    }

    [Fact]
    public async Task Page_with_many_authors_needs_as_many_queries_as_a_page_with_one()
    {
        string[] people = [.. Enumerable.Range(1, 30).Select(number => $"person-{number}")];
        await SaveFriendsAsync("anna", people);
        var small = await CreateWithAsync("anna", people[0]);
        await AddMessagesAsync(small, "anna", 1);
        var large = await CreateWithAsync("anna", people);
        await AddMessagesAsync(large, "anna", 19);

        Api.Logs.Clear();
        await HistoryAsync("anna", small);
        var queries = CountQueries();
        Api.Logs.Clear();
        var page = await HistoryAsync("anna", large);

        Assert.Equal((4, 4), (queries, CountQueries()));
        Assert.Equal((50, 31, 19), (page["items"]!.AsArray().Count, People(page).Count, page["readCounts"]!.AsArray().Count));
    }

    [Fact]
    public async Task Stranger_reads_and_marks_nothing()
    {
        await SaveFriendsAsync("anna", "ben", "former", "invited");
        await SavePeopleAsync("stranger");
        var group = await CreateWithAsync("anna", "ben", "former");
        await InviteAsync("anna", group, "invited");
        await RemoveAsync("anna", group, "former");
        foreach (var person in new[] { "stranger", "former", "invited" })
        {
            await using var tab = await OpenTabAsync(person);
            Assert.Equal("NOT_FOUND", (string?)(await tab.MarkAsync(group, 1000))["error"]!["code"]);
            AssertFails(await CallAsync(person, HttpMethod.Get, $"/v1/conversations/{group}"), HttpStatusCode.NotFound, "NOT_FOUND");
            foreach (var query in new[] { "", "?afterSeq=0", "?beforeSeq=100" })
            {
                AssertFails(await CallAsync(person, HttpMethod.Get, $"/v1/conversations/{group}/messages{query}"), HttpStatusCode.NotFound, "NOT_FOUND");
            }
        }
    }

    [Fact]
    public async Task Late_clock_of_an_instance_does_not_move_the_group_back()
    {
        await SaveFriendsAsync("anna", "ben");
        var group = await CreateWithAsync("anna", "ben");
        await ExecuteAsync($"UPDATE conversations SET last_message_at = now() + interval '1 minute' WHERE id = '{group}'");
        var before = (string?)(await CallAsync("anna", HttpMethod.Get, $"/v1/conversations/{group}")).Body!["updatedAt"];

        await RenameAsync("anna", group, "Book club");
        await LeaveAsync("anna", group);

        var chat = (await CallAsync("ben", HttpMethod.Get, $"/v1/conversations/{group}")).Body!;
        Assert.Equal(before, (string?)chat["updatedAt"]);
        Assert.Equal(before, (string?)chat["lastMessage"]!["createdAt"]);
    }

    [Theory]
    [InlineData("UPDATE messages SET event = 'OTHER' WHERE event = 'CREATED'", "ck_messages_event")]
    [InlineData("UPDATE messages SET body = 'Anna' WHERE event = 'JOINED'", "ck_messages_event")]
    [InlineData("UPDATE messages SET sender_id = NULL WHERE event = 'JOINED'", "ck_messages_event")]
    [InlineData("UPDATE messages SET kind = 'TEXT' WHERE event = 'JOINED'", "ck_messages_event")]
    [InlineData("UPDATE messages SET client_message_id = gen_random_uuid() WHERE event = 'JOINED'", "ck_messages_kind")]
    [InlineData("UPDATE messages SET subject_id = 'ben' WHERE event = 'CREATED'", "ck_messages_subject_id")]
    [InlineData("UPDATE messages SET subject_id = NULL WHERE event = 'REMOVED'", "ck_messages_subject_id")]
    [InlineData("UPDATE messages SET subject_id = sender_id WHERE event = 'REMOVED'", "ck_messages_subject_id")]
    public async Task Database_rejects_a_system_message_that_says_something_else(string sql, string constraint)
    {
        await SaveFriendsAsync("anna", "ben");
        var group = await CreateWithAsync("anna", "ben");
        await RemoveAsync("anna", group, "ben");

        var error = await Assert.ThrowsAsync<Npgsql.PostgresException>(() => ExecuteAsync(sql));

        Assert.Equal(constraint, error.ConstraintName);
    }

    /// <summary>
    /// People come, go, rename and write at once through two instances. Anna stays, so her tab must get every message of the
    /// group exactly once.
    /// </summary>
    [Fact]
    public async Task Parallel_changes_and_texts_on_two_instances_have_no_gap_and_no_duplicate()
    {
        await using var second = await StartAsync(Settings);
        SocialChatApi[] apis = [Api, second];
        string[] people = [.. Enumerable.Range(1, 8).Select(number => $"person-{number}")];
        await SaveFriendsAsync("anna", people);
        var group = await CreateWithAsync("anna", people[..4]);
        await InviteAsync("anna", group, people[4..]);
        ChatTab[] anna = [await OpenTabAsync("anna"), await OpenTabAsync("anna", second)];
        var tabs = new List<ChatTab>();
        foreach (var (person, index) in people.Select((person, index) => (person, index)))
        {
            tabs.Add(await OpenTabAsync(person, apis[index % 2]));
        }

        var start = (long)(await ExecuteAsync($"SELECT last_seq FROM conversations WHERE id = '{group}'"))!;
        var invites = await Task.WhenAll(people[4..].Select(person => InviteIdAsync(person, group)));
        var statuses = await Task.WhenAll(
        [
            .. Enumerable.Range(0, 10).Select(number => StatusAsync(CallAsync(apis[number % 2], "anna", HttpMethod.Patch, $"{Groups}/{group}", new JsonObject { ["title"] = $"Club {number}" }))),
            .. people[..2].Select((person, index) => StatusAsync(CallAsync(apis[index], person, HttpMethod.Delete, $"{Groups}/{group}/members/{person}"))),
            .. people[2..4].Select((person, index) => StatusAsync(CallAsync(apis[index], "anna", HttpMethod.Delete, $"{Groups}/{group}/members/{person}"))),
            .. people[4..].Select((person, index) => StatusAsync(CallAsync(apis[index % 2], person, HttpMethod.Post, $"{MyInvites}/{invites[index]}/accept"))),
            .. anna.Concat(tabs).SelectMany((tab, index) => Enumerable.Range(0, 10).Select(number => TrySendAsync(tab, $"Text {index}-{number}"))),
        ]);

        Assert.All(statuses[..18], status => Assert.InRange(status, 200, 299));
        Assert.All(statuses[18..38], status => Assert.Equal(1, status));
        var texts = statuses[18..].Sum();
        var lastSeq = (long)(await ExecuteAsync($"SELECT last_seq FROM conversations WHERE id = '{group}'"))!;
        Assert.Equal(start + 18 + texts, lastSeq);
        Assert.Equal(
            $"{lastSeq} 1 {lastSeq} t",
            await ExecuteAsync(
                $"""
                SELECT concat_ws(' ', count(DISTINCT seq), min(seq), max(seq), max(created_at) = (SELECT last_message_at FROM conversations WHERE id = '{group}'))
                FROM messages WHERE conversation_id = '{group}'
                """));
        Assert.Equal(0, await CountAsync($"messages a JOIN messages b ON a.conversation_id = b.conversation_id AND a.seq < b.seq AND a.created_at > b.created_at WHERE a.conversation_id = '{group}'"));
        Assert.Equal(0, await CountAsync("conversation_members m JOIN messages j ON j.conversation_id = m.conversation_id AND j.event = 'JOINED' AND j.sender_id = m.user_id WHERE m.joined_seq <> j.seq - 1"));

        // Without Redis (CH-B11) a tab gets only the events of its own instance, so both tabs together have everything.
        await WaitAsync(() => anna.Sum(tab => tab.Received.Count) >= 18 + texts);
        Assert.Equal(
            Enumerable.Range((int)start + 1, 18 + texts),
            anna.SelectMany(tab => tab.Received).Select(message => (int)message["seq"]!).Order());
        await DisposeAsync([.. anna, .. tabs]);

        static async Task<int> StatusAsync(Task<Answer> call) => (int)(await call).Status;

        // 1 when it was saved, and 0 when the person was not a member at this moment.
        async Task<int> TrySendAsync(ChatTab tab, string text)
        {
            var reply = await tab.SendAsync(group, text, ChatTab.NewId());
            Assert.True((string?)reply["error"]?["code"] is null or "NOT_FOUND", reply.ToJsonString());
            return reply["error"] is null ? 1 : 0;
        }
    }

    private static Dictionary<string, JsonNode?> People(JsonNode page) =>
        page["people"]!.AsArray().ToDictionary(entry => (string)entry!["userId"]!, entry => entry!["person"]);

    private async Task<int> UnreadAsync(string userId, string group) =>
        (int)(await CallAsync(userId, HttpMethod.Get, $"/v1/conversations/{group}")).Body!["unreadCount"]!;

    private async Task<int> TotalAsync(string userId) =>
        (int)(await CallAsync(userId, HttpMethod.Get, "/v1/me/counters")).Body!["unreadMessages"]!;
}
