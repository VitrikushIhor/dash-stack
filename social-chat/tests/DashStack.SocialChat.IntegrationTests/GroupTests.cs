using System.Net;
using System.Text.Json.Nodes;
using Npgsql;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class GroupTests(PostgresServer server, CoreApi coreApi)
    : GroupTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    [Fact]
    public async Task Creator_owns_the_new_group_and_sees_it_in_the_list()
    {
        await SaveFriendsAsync("anna", "ben", "carl");

        var created = await TryCreateAsync("anna", "  Film club \n", "ben", "carl");

        Assert.Equal((HttpStatusCode.Created, 1), (created.Status, created.Body!.AsObject().Count));
        var group = created.Text("conversationId")!;
        var row = (await CallAsync("anna", HttpMethod.Get, "/v1/conversations?kind=GROUP")).Body!["items"]!.AsArray().Single()!;
        Assert.Equal((group, "GROUP", "Film club"), ((string?)row["id"], (string?)row["kind"], (string?)row["title"]));
        Assert.Equal((1, "OWNER"), ((int)row["group"]!["memberCount"]!, (string?)row["group"]!["role"]));
        Assert.Null(row["partner"]);
        Assert.Equal((1, "CREATED", "anna", 0), ((int)row["lastMessage"]!["seq"]!, (string?)row["lastMessage"]!["event"], (string?)row["lastMessage"]!["senderId"], (int)row["unreadCount"]!));
        Assert.True(JsonNode.DeepEquals(row, (await CallAsync("anna", HttpMethod.Get, $"/v1/conversations/{group}")).Body));
        Assert.Equal("anna OWNER", await DescribeMembersAsync("anna", group));
        Assert.Equal(["ben", "carl"], (await InvitedAsync("anna", group)).Order(StringComparer.Ordinal));
        Assert.Empty((await CallAsync("ben", HttpMethod.Get, "/v1/conversations?kind=GROUP")).Ids);
        Assert.Equal(1, await CountAsync("conversation_members WHERE kind = 'GROUP'"));
    }

    [Theory]
    [InlineData(null, "REQUIRED")]
    [InlineData(" \n ", "REQUIRED")]
    [InlineData("\u200B\u200B\u200B", "REQUIRED")]
    [InlineData(" ab ", "TOO_SHORT")]
    [InlineData("abc", null)]
    [InlineData("🎬🎬", "TOO_SHORT")]
    [InlineData("🎬🎬🎬", null)]
    [InlineData("60", null)]
    [InlineData("61", "TOO_LONG")]
    [InlineData("Film\nclub", "NOT_SUPPORTED")]
    [InlineData("Film \u202Ebulc", "NOT_SUPPORTED")]
    public async Task Name_has_3_to_60_characters_in_one_line(string? title, string? reason)
    {
        await SaveFriendsAsync("anna", "ben");
        // The length of an emoji counts as one.
        title = title is "60" or "61" ? string.Concat(Enumerable.Repeat("🎬", int.Parse(title, System.Globalization.CultureInfo.InvariantCulture))) : title;
        var existing = await CreateAsync("anna", "ben");

        var created = await TryCreateAsync("anna", title, "ben");
        var renamed = await RenameAsync("anna", existing, title);

        if (reason is null)
        {
            Assert.Equal((HttpStatusCode.Created, HttpStatusCode.NoContent), (created.Status, renamed.Status));
            Assert.Equal(2, await CountAsync($"conversations WHERE title = '{title}'"));
        }
        else
        {
            Assert.All([created, renamed], answer => AssertFails(answer, HttpStatusCode.BadRequest, "VALIDATION_FAILED"));
            Assert.All([created, renamed], answer => Assert.Equal([$"title:{reason}"], Errors(answer)));
        }
    }

    [Theory]
    [InlineData("REQUIRED")]
    [InlineData("REQUIRED", "ben", " ")]
    [InlineData("NOT_SUPPORTED", "ben", "anna")]
    [InlineData("NOT_SUPPORTED", "be\u0000n")]
    [InlineData("DUPLICATE", "ben", "carl", "ben")]
    public async Task Wrong_people_are_named_together_with_the_wrong_name(string reason, params string[] people)
    {
        await SaveFriendsAsync("anna", "ben", "carl");
        var group = await CreateAsync("anna", "ben");

        Assert.Equal(["title:TOO_SHORT", $"inviteeIds:{reason}"], Errors(await TryCreateAsync("anna", "ab", people)));
        Assert.Equal([$"inviteeIds:{reason}"], Errors(await InviteAsync("anna", group, people)));
        Assert.Equal(["title:REQUIRED", "inviteeIds:REQUIRED"], Errors(await CallAsync("anna", HttpMethod.Post, Groups, new JsonObject())));
        Assert.Equal(1, await CountAsync("conversations WHERE kind = 'GROUP'"));
    }

    [Fact]
    public async Task Person_without_a_profile_cannot_create_a_group()
    {
        AssertFails(await TryCreateAsync("anna", Title, "ben"), HttpStatusCode.NotFound, "PROFILE_REQUIRED");
    }

    [Fact]
    public async Task One_person_who_is_not_allowed_stops_the_whole_call_and_the_answer_says_nothing_about_them()
    {
        await SaveFriendsAsync("anna", "ben", "deleted");
        await SavePeopleAsync("stranger", "asked");
        await SaveAsync("hidden", isDiscoverable: false);
        await RequestAsync("anna", "asked");
        await StoreChatsAsync("ben", "stranger", "hidden");
        await ExecuteAsync("DELETE FROM profiles WHERE user_id = 'deleted'");
        var group = await CreateAsync("anna", "ben");
        await JoinAsync("ben", group);
        var created = new List<(string, int)>();
        var invited = new List<(string, int)>();

        foreach (var person in new[] { "stranger", "asked", "hidden", "deleted", "nobody" })
        {
            Api.Logs.Clear();
            created.Add(((await TryCreateAsync("anna", Title, "ben", person)).ToString(), CountQueries()));
            Api.Logs.Clear();
            invited.Add(((await InviteAsync("anna", group, "ben", person)).ToString(), CountQueries()));
        }

        Assert.Contains("NOT_ALLOWED", Assert.Single(created.Distinct()).Item1, StringComparison.Ordinal);
        Assert.Contains("NOT_ALLOWED", Assert.Single(invited.Distinct()).Item1, StringComparison.Ordinal);
        Assert.Equal((1, 1), (await CountAsync("conversations WHERE kind = 'GROUP'"), await CountAsync("group_invites")));
        Assert.Equal(2, await CountAsync("group_actions"));
    }

    [Fact]
    public async Task Members_have_only_what_the_group_needs_also_of_a_hidden_profile()
    {
        await SaveFriendsAsync("anna", "ben", "carl");
        var group = await CreateWithAsync("anna", "ben", "carl");
        await SaveAsync("carl", isDiscoverable: false);
        await ExecuteAsync("DELETE FROM profiles WHERE user_id = 'ben'");

        var members = (await MembersAsync("carl", group)).Body!["items"]!.AsArray();

        Assert.Equal("""{"userId":"ben","role":"MEMBER","person":null}""", members[1]!.ToJsonString());
        Assert.Equal(
            """{"userId":"carl","role":"MEMBER","person":{"userId":"carl","displayName":"Name of carl","avatarKey":null,"nativeLanguages":["en"]}}""",
            members[2]!.ToJsonString());
        Assert.Equal("anna OWNER, ben MEMBER, carl MEMBER", await DescribeMembersAsync("anna", group));
    }

    [Fact]
    public async Task Stranger_gets_the_same_answer_as_for_an_unknown_a_malformed_and_a_direct_chat_id()
    {
        await SaveFriendsAsync("anna", "ben", "invited", "former");
        await SavePeopleAsync("carl");
        var group = await CreateWithAsync("anna", "ben", "former");
        await InviteAsync("anna", group, "invited");
        await LeaveAsync("former", group);
        var direct = (string)(await ExecuteAsync("SELECT id::text FROM conversations WHERE user_low_id = 'anna' AND user_high_id = 'ben'"))!;
        await StoreChatsAsync("carl", "ben");

        foreach (var call in new Func<string, string, Task<Answer>>[]
        {
            (user, id) => RenameAsync(user, id, "Book club"),
            (user, id) => MembersAsync(user, id),
            (user, id) => RemoveAsync(user, id, "ben"),
            (user, id) => RemoveAsync(user, id, user),
            (user, id) => SentAsync(user, id),
            (user, id) => InviteAsync(user, id, "ben"),
        })
        {
            var unknown = await call("carl", UnknownId);
            AssertFails(unknown, HttpStatusCode.NotFound, "NOT_FOUND");
            foreach (var (user, id) in new[] { ("carl", group), ("carl", "not-an-id"), ("anna", direct), ("invited", group), ("former", group) })
            {
                Assert.Equal(unknown.ToString(), (await call(user, id)).ToString());
            }
        }

        Assert.Equal("anna OWNER, ben MEMBER", await DescribeMembersAsync("anna", group));
    }

    [Fact]
    public async Task Member_who_is_not_the_owner_can_only_read_and_leave()
    {
        await SaveFriendsAsync("anna", "ben", "carl");
        await StoreChatsAsync("ben", "carl");
        var group = await CreateWithAsync("anna", "ben", "carl");

        foreach (var answer in new[]
        {
            await RenameAsync("ben", group, "Book club"),
            await RemoveAsync("ben", group, "carl"),
            await RemoveAsync("ben", group, "anna"),
            await RemoveAsync("ben", group, "nobody"),
            await SentAsync("ben", group),
            await InviteAsync("ben", group, "carl"),
        })
        {
            AssertFails(answer, HttpStatusCode.Forbidden, "NOT_ALLOWED");
        }

        Assert.Equal("anna OWNER, ben MEMBER, carl MEMBER", await DescribeMembersAsync("ben", group));
        await LeaveAsync("ben", group);
        Assert.Equal("anna OWNER, carl MEMBER", await DescribeMembersAsync("carl", group));
    }

    [Fact]
    public async Task Owner_removes_a_person_once()
    {
        await SaveFriendsAsync("anna", "ben");
        var group = await CreateWithAsync("anna", "ben");

        Assert.Equal(HttpStatusCode.NoContent, (await RemoveAsync("anna", group, "ben")).Status);
        AssertFails(await RemoveAsync("anna", group, "ben"), HttpStatusCode.NotFound, "NOT_FOUND");
        AssertFails(await RemoveAsync("anna", group, "nobody"), HttpStatusCode.NotFound, "NOT_FOUND");
        Assert.Equal("anna OWNER", await DescribeMembersAsync("anna", group));
    }

    [Fact]
    public async Task Longest_standing_member_becomes_the_owner_and_the_open_invites_stay()
    {
        await SaveFriendsAsync("anna", "ben", "carl", "zoe", "invited");
        await StoreChatsAsync("zoe", "dora");
        await SavePeopleAsync("dora");
        // Zoe joins first, although her ID is the last one.
        var group = await CreateWithAsync("anna", "zoe", "ben", "carl");
        await InviteAsync("anna", group, "invited");

        await LeaveAsync("anna", group);

        Assert.Equal("zoe OWNER, ben MEMBER, carl MEMBER", await DescribeMembersAsync("ben", group));
        Assert.Equal(["invited"], await InvitedAsync("zoe", group));
        var invite = (await CallAsync("invited", HttpMethod.Get, MyInvites)).Body!["items"]![0]!;
        Assert.Equal(("anna", "zoe"), ((string?)invite["inviter"]!["userId"], (string?)invite["members"]![0]!["userId"]));
        Assert.Equal(HttpStatusCode.OK, (await InviteAsync("zoe", group, "dora")).Status);
        await JoinAsync("invited", group);
        Assert.Equal(1, await CountAsync($"conversation_members WHERE conversation_id = '{group}' AND role = 'OWNER'"));
    }

    [Fact]
    public async Task Former_owner_who_comes_back_is_the_last_in_line()
    {
        await SaveFriendsAsync("anna", "ben", "carl");
        var group = await CreateWithAsync("anna", "ben", "carl");
        await LeaveAsync("anna", group);
        Assert.Equal(HttpStatusCode.OK, (await InviteAsync("ben", group, "anna")).Status);
        await JoinAsync("anna", group);

        await LeaveAsync("ben", group);

        Assert.Equal("carl OWNER, anna MEMBER", await DescribeMembersAsync("anna", group));
    }

    [Fact]
    public async Task Order_of_joining_does_not_depend_on_the_clock_of_an_instance()
    {
        await SaveFriendsAsync("anna", "ben", "carl");
        await using var late = await StartAsync(time: new StoppedTime(DateTimeOffset.UtcNow.AddHours(-1)));
        var group = await CreateAsync("anna", "ben", "carl");
        await JoinAsync("carl", group);

        var joined = await CallAsync(late, "ben", HttpMethod.Post, $"{MyInvites}/{await InviteIdAsync("ben", group)}/accept");

        Assert.Equal(HttpStatusCode.OK, joined.Status);
        Assert.Equal("anna OWNER, carl MEMBER, ben MEMBER", await DescribeMembersAsync("anna", group));
    }

    [Fact]
    public async Task Last_person_who_leaves_deletes_the_group_with_its_messages_and_invites()
    {
        await SaveFriendsAsync("anna", "ben", "carl");
        var group = await CreateWithAsync("anna", "ben");
        await InviteAsync("anna", group, "carl");
        await AddMessagesAsync(group, "ben", 3);
        await LeaveAsync("anna", group);
        var invite = await InviteIdAsync("carl", group);

        await LeaveAsync("ben", group);

        foreach (var rows in new[] { "conversations WHERE kind = 'GROUP'", "conversation_members WHERE kind = 'GROUP'", "messages", "group_invites" })
        {
            Assert.Equal(0, await CountAsync(rows));
        }

        AssertFails(await AnswerAsync("carl", invite, "accept"), HttpStatusCode.NotFound, "NOT_FOUND");
        AssertFails(await AnswerAsync("carl", invite, "decline"), HttpStatusCode.NotFound, "NOT_FOUND");
        Assert.Empty((await CallAsync("carl", HttpMethod.Get, MyInvites)).Ids);
    }

    [Fact]
    public async Task List_shows_each_group_with_its_members_and_my_role_in_a_constant_number_of_queries()
    {
        await SaveFriendsAsync("anna", "ben", "carl");
        var small = await CreateWithAsync("anna", "ben");
        var large = await CreateWithAsync("anna", "ben", "carl");
        await CallAsync("ben", HttpMethod.Get, "/v1/conversations");
        Api.Logs.Clear();
        var list = await CallAsync("ben", HttpMethod.Get, "/v1/conversations?kind=GROUP");
        var queries = CountQueries();

        var groups = list.Body!["items"]!.AsArray().ToDictionary(row => (string)row!["id"]!, row => $"{row!["group"]!["memberCount"]} {row["group"]!["role"]}");
        Assert.Equal(("2 MEMBER", "3 MEMBER"), (groups[small], groups[large]));
        await CreateWithAsync("anna", "ben");
        Api.Logs.Clear();
        Assert.Equal(3, (await CallAsync("ben", HttpMethod.Get, "/v1/conversations?kind=GROUP")).Ids.Count);
        Assert.Equal(queries, CountQueries());
    }

    [Theory]
    [InlineData("GET", MyInvites)]
    [InlineData("POST", Groups)]
    [InlineData("GET", Groups + "/" + UnknownId + "/members")]
    [InlineData("GET", Groups + "/" + UnknownId + "/invites")]
    [InlineData("DELETE", Groups + "/" + UnknownId + "/members/anna")]
    [InlineData("POST", MyInvites + "/" + UnknownId + "/accept")]
    public async Task Groups_need_sign_in(string method, string address)
    {
        using var client = Api.CreateClient();
        using var request = new HttpRequestMessage(new HttpMethod(method), address);
        using var response = await client.SendAsync(request, Cancellation);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Theory]
    [InlineData("UPDATE conversations SET title = 'ab' WHERE kind = 'GROUP'", "ck_conversations_title")]
    [InlineData("UPDATE conversations SET title = repeat('a', 61) WHERE kind = 'GROUP'", "ck_conversations_title")]
    [InlineData("UPDATE conversations SET title = ' abc' WHERE kind = 'GROUP'", "ck_conversations_title")]
    [InlineData("UPDATE conversation_members SET role = 'OWNER' WHERE kind = 'GROUP'", "ix_conversation_members_owner")]
    [InlineData("INSERT INTO group_invites SELECT gen_random_uuid(), conversation_id, inviter_id, invitee_id, 'PENDING', created_at, expires_at FROM group_invites WHERE status = 'PENDING'", "ix_group_invites_open_invitee")]
    [InlineData("UPDATE group_invites SET status = 'OTHER'", "ck_group_invites_status")]
    [InlineData("UPDATE group_invites SET inviter_id = invitee_id", "ck_group_invites_people")]
    [InlineData("UPDATE group_invites SET expires_at = expires_at + interval '1 second'", "ck_group_invites_expires_at")]
    [InlineData("UPDATE group_invites SET conversation_id = gen_random_uuid()", "fk_group_invites_conversations_conversation_id")]
    [InlineData("UPDATE group_actions SET action = 'OTHER'", "ck_group_actions_action")]
    public async Task Database_rejects_what_the_rules_forbid(string sql, string constraint)
    {
        await SaveFriendsAsync("anna", "ben", "carl");
        var group = await CreateAsync("anna", "ben", "carl");
        await JoinAsync("ben", group);

        var error = await Assert.ThrowsAsync<PostgresException>(() => ExecuteAsync(sql));

        Assert.Equal(constraint, error.ConstraintName);
    }

    [Fact]
    public async Task Logs_have_no_group_name_and_no_person_name_at_the_most_detailed_level()
    {
        const string secret = "do-not-log-this-group";
        await SaveFriendsAsync("anna", "ben", "carl");
        await using var ben = await OpenTabAsync("ben");
        var group = (await TryCreateAsync("anna", secret, "ben")).Text("conversationId")!;
        await TryCreateAsync("anna", secret + '\u202E', "ben");
        await InviteAsync("anna", group, "carl");
        await CallAsync("ben", HttpMethod.Get, MyInvites);
        await JoinAsync("ben", group);
        await RenameAsync("anna", group, $"{secret}-2");
        await MembersAsync("ben", group);
        await SentAsync("anna", group);
        await CallAsync("ben", HttpMethod.Get, "/v1/conversations");
        Assert.Contains($"RENAMED anna {secret}-2", await DescribeHistoryAsync("ben", group));
        await ben.ReadAsync(group, 1000);
        await LeaveAsync("anna", group);
        await WaitAsync(() => ben.Groups.Count >= 4);

        var logs = Api.Logs.GetSnapshot()
            .Select(record => $"{record.Message} {record.Exception} {string.Join(' ', record.StructuredState ?? [])}")
            .ToList();

        Assert.Contains(logs, log => log.Contains("INSERT INTO group_invites", StringComparison.Ordinal));
        Assert.DoesNotContain(logs, log => log.Contains(secret, StringComparison.Ordinal) || log.Contains("Name of", StringComparison.Ordinal));
    }
}
