using System.Net;
using System.Text.Json.Nodes;
using Npgsql;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class RequestTests(PostgresServer server, CoreApi coreApi)
    : RequestTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    [Fact]
    public async Task Both_people_see_an_open_request_from_their_side()
    {
        await SavePeopleAsync("anna", "ben");

        var sent = await SendAsync("anna", "ben", $"  {Intro}\n");

        Assert.Equal(HttpStatusCode.Created, sent.Status);
        Assert.Equal(["box", "expiresAt", "id", "intro", "partner", "sentAt"], sent.Body!.AsObject().Select(property => property.Key).Order(StringComparer.Ordinal));
        Assert.Equal(("OUTGOING", Intro), (sent.Text("box"), sent.Text("intro")));
        Assert.Equal(TimeSpan.FromDays(14), (DateTimeOffset)sent.Body["expiresAt"]! - (DateTimeOffset)sent.Body["sentAt"]!);

        var outgoing = await ListAsync("anna", "outgoing");
        Assert.True(JsonNode.DeepEquals(sent.Body, Assert.Single(outgoing.Body!["items"]!.AsArray())), outgoing.ToString());
        var incoming = Assert.Single((await ListAsync("ben", "incoming")).Body!["items"]!.AsArray())!;
        Assert.Equal(("INCOMING", "anna", "Name of anna"), ((string?)incoming["box"], (string?)incoming["partner"]!["userId"], (string?)incoming["partner"]!["displayName"]));
        Assert.Equal(("uk", "A1", "en"), ((string?)incoming["partner"]!["learningLanguage"], (string?)incoming["partner"]!["learningLevel"], (string?)incoming["partner"]!["nativeLanguages"]![0]));
        Assert.Empty((await ListAsync("anna", "incoming")).Ids);
        Assert.Empty((await ListAsync("ben", "outgoing")).Ids);
        Assert.Equal((0, 1), (await OpenRequestsAsync("anna"), await OpenRequestsAsync("ben")));
    }

    [Fact]
    public async Task Accepting_creates_one_chat_with_both_members_and_keeps_the_introduction()
    {
        await SavePeopleAsync("anna", "ben");
        var id = await RequestAsync("anna", "ben");

        var first = await AcceptAsync("ben", id);
        var second = await AcceptAsync("ben", id);

        Assert.Equal((HttpStatusCode.OK, HttpStatusCode.OK), (first.Status, second.Status));
        Assert.Equal(first.Text("conversationId"), second.Text("conversationId"));
        Assert.Equal(1, await CountAsync("conversations"));
        Assert.Equal(
            "DIRECT:anna,ben:0:MEMBER,MEMBER:anna,ben",
            await ExecuteAsync(
                $"""
                SELECT kind || ':' || user_low_id || ',' || user_high_id || ':' || last_seq || ':'
                    || (SELECT string_agg(role, ',') FROM conversation_members WHERE conversation_id = c.id) || ':'
                    || (SELECT string_agg(user_id, ',' ORDER BY user_id) FROM conversation_members WHERE conversation_id = c.id)
                FROM conversations c WHERE id = '{first.Text("conversationId")}'
                """));
        // CH-B7 makes the introduction the first message.
        Assert.Equal(Intro, await ExecuteAsync($"SELECT intro FROM chat_requests WHERE conversation_id = '{first.Text("conversationId")}'"));
        Assert.Empty((await ListAsync("ben", "incoming")).Ids);
        Assert.Empty((await ListAsync("anna", "outgoing")).Ids);
        Assert.Equal(0, await OpenRequestsAsync("ben"));
    }

    [Fact]
    public async Task People_with_a_chat_cannot_send_a_request_even_later()
    {
        await SavePeopleAsync("anna", "ben");
        await AcceptAsync("ben", await RequestAsync("anna", "ben"));

        AssertFails(await SendAsync("anna", "ben"), HttpStatusCode.Forbidden, "NOT_ALLOWED");
        AssertFails(await SendAsync("ben", "anna"), HttpStatusCode.Forbidden, "NOT_ALLOWED");
        await PassAsync(TimeSpan.FromDays(31));
        AssertFails(await SendAsync("anna", "ben"), HttpStatusCode.Forbidden, "NOT_ALLOWED");
    }

    [Fact]
    public async Task Open_request_in_either_direction_is_already_pending()
    {
        await SavePeopleAsync("anna", "ben");
        await RequestAsync("anna", "ben");

        AssertFails(await SendAsync("anna", "ben"), HttpStatusCode.Conflict, "ALREADY_PENDING", box: "OUTGOING");
        AssertFails(await SendAsync("ben", "anna"), HttpStatusCode.Conflict, "ALREADY_PENDING", box: "INCOMING");
    }

    [Fact]
    public async Task Answer_to_a_cancelled_or_expired_request_has_its_state()
    {
        await SavePeopleAsync("anna", "ben", "carl");
        var cancelled = await RequestAsync("anna", "ben");
        Assert.Equal(HttpStatusCode.NoContent, (await CancelAsync("anna", cancelled)).Status);
        Assert.Equal(HttpStatusCode.NoContent, (await CancelAsync("anna", cancelled)).Status);
        var expired = await RequestAsync("anna", "carl");
        await PassAsync(TimeSpan.FromDays(14));

        AssertFails(await AcceptAsync("ben", cancelled), HttpStatusCode.Conflict, "NO_LONGER_ACTIVE", state: "CANCELLED");
        AssertFails(await DeclineAsync("ben", cancelled), HttpStatusCode.Conflict, "NO_LONGER_ACTIVE", state: "CANCELLED");
        AssertFails(await AcceptAsync("carl", expired), HttpStatusCode.Conflict, "NO_LONGER_ACTIVE", state: "EXPIRED");
        AssertFails(await DeclineAsync("carl", expired), HttpStatusCode.Conflict, "NO_LONGER_ACTIVE", state: "EXPIRED");
        AssertFails(await CancelAsync("anna", expired), HttpStatusCode.Conflict, "NO_LONGER_ACTIVE", state: "EXPIRED");
        Assert.Equal(0, await CountAsync("conversations"));
        // Nothing has changed the row, so the expiry did not need a job.
        Assert.Equal("PENDING", await ExecuteAsync($"SELECT status FROM chat_requests WHERE id = '{expired}'"));
        Assert.Empty((await ListAsync("carl", "incoming")).Ids);
        Assert.Empty((await ListAsync("anna", "outgoing")).Ids);
        Assert.Equal(0, await OpenRequestsAsync("carl"));
    }

    [Fact]
    public async Task Cancelling_an_accepted_request_says_that_it_was_accepted()
    {
        await SavePeopleAsync("anna", "ben");
        var id = await RequestAsync("anna", "ben");
        await AcceptAsync("ben", id);

        AssertFails(await CancelAsync("anna", id), HttpStatusCode.Conflict, "NO_LONGER_ACTIVE", state: "ACCEPTED");
        AssertFails(await DeclineAsync("ben", id), HttpStatusCode.Conflict, "NO_LONGER_ACTIVE", state: "ACCEPTED");
    }

    [Fact]
    public async Task Next_request_is_possible_30_days_after_sending_and_replaces_the_expired_row()
    {
        await SavePeopleAsync("anna", "ben");
        await RequestAsync("anna", "ben");
        await PassAsync(TimeSpan.FromDays(30) - TimeSpan.FromMinutes(5));
        AssertFails(await SendAsync("anna", "ben"), HttpStatusCode.Forbidden, "NOT_ALLOWED");

        await PassAsync(TimeSpan.FromMinutes(5));
        await RequestAsync("anna", "ben");

        Assert.Equal(1, await CountAsync("chat_requests WHERE status = 'EXPIRED'"));
        Assert.Equal(1, await CountAsync("chat_requests WHERE status = 'PENDING'"));
    }

    [Fact]
    public async Task Recipient_can_ask_at_once_after_the_request_expired_or_was_cancelled()
    {
        await SavePeopleAsync("anna", "ben", "carl");
        await RequestAsync("anna", "ben");
        await PassAsync(TimeSpan.FromDays(14));
        await CancelAsync("anna", await RequestAsync("anna", "carl"));

        await RequestAsync("ben", "anna");
        await RequestAsync("carl", "anna");

        Assert.Equal(2, await OpenRequestsAsync("anna"));
    }

    [Fact]
    public async Task Only_the_two_people_reach_a_request_and_only_from_their_side()
    {
        await SavePeopleAsync("anna", "ben", "carl");
        var id = await RequestAsync("anna", "ben");

        foreach (var answer in new[] { await AcceptAsync("carl", id), await DeclineAsync("carl", id), await CancelAsync("carl", id), await AcceptAsync("nobody", id), await DeclineAsync("nobody", id), await CancelAsync("nobody", id), await AcceptAsync("ben", Guid.NewGuid().ToString()), await CancelAsync("anna", "not-an-id") })
        {
            AssertFails(answer, HttpStatusCode.NotFound, "NOT_FOUND");
        }

        AssertFails(await AcceptAsync("anna", id), HttpStatusCode.Forbidden, "NOT_ALLOWED");
        AssertFails(await DeclineAsync("anna", id), HttpStatusCode.Forbidden, "NOT_ALLOWED");
        AssertFails(await CancelAsync("ben", id), HttpStatusCode.Forbidden, "NOT_ALLOWED");
        Assert.Equal([id], (await ListAsync("ben", "incoming")).Ids);
    }

    [Fact]
    public async Task Hidden_and_unknown_recipients_give_the_same_answer()
    {
        await SavePeopleAsync("anna");
        await SaveAsync("hidden", isDiscoverable: false);

        var hidden = await SendAsync("anna", "hidden");

        AssertFails(hidden, HttpStatusCode.NotFound, "NOT_FOUND");
        Assert.Equal(hidden.ToString(), (await SendAsync("anna", "nobody")).ToString());
        Assert.Equal(hidden.ToString(), (await SendAsync("anna", "😀")).ToString());
    }

    [Theory]
    [InlineData("hidden")]
    [InlineData("nobody")]
    public async Task Hidden_and_unknown_people_take_the_same_two_queries(string person)
    {
        await SavePeopleAsync("anna");
        await SaveAsync("hidden", isDiscoverable: false);

        Api.Logs.Clear();
        AssertFails(await PartnerAsync("anna", person), HttpStatusCode.NotFound, "NOT_FOUND");
        Assert.Equal(2, CountQueries());

        Api.Logs.Clear();
        AssertFails(await SendAsync("anna", person), HttpStatusCode.NotFound, "NOT_FOUND");
        Assert.Equal(2, CountQueries());
    }

    [Fact]
    public async Task Request_makes_a_hidden_person_visible_to_the_other_one_for_30_days()
    {
        await SavePeopleAsync("anna", "carl");
        await SaveAsync("hidden", isDiscoverable: false);
        await RequestAsync("hidden", "anna");

        Assert.Equal("INCOMING", (string?)(await PartnerAsync("anna", "hidden")).Body!["request"]!["box"]);
        AssertFails(await PartnerAsync("carl", "hidden"), HttpStatusCode.NotFound, "NOT_FOUND");
        AssertFails(await SendAsync("anna", "hidden"), HttpStatusCode.Conflict, "ALREADY_PENDING", box: "INCOMING");

        // "You can send your own request to Sam" must be true, also when Sam is hidden.
        await PassAsync(TimeSpan.FromDays(15));
        Assert.Equal(HttpStatusCode.OK, (await PartnerAsync("anna", "hidden")).Status);
        await PassAsync(TimeSpan.FromDays(15));
        AssertFails(await PartnerAsync("anna", "hidden"), HttpStatusCode.NotFound, "NOT_FOUND");
        AssertFails(await SendAsync("anna", "hidden"), HttpStatusCode.NotFound, "NOT_FOUND");
    }

    [Fact]
    public async Task Chat_makes_a_hidden_person_visible_for_good()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = (await AcceptAsync("ben", await RequestAsync("anna", "ben"))).Text("conversationId");
        await SaveAsync("ben", isDiscoverable: false);
        await PassAsync(TimeSpan.FromDays(400));

        var partner = await PartnerAsync("anna", "ben");

        Assert.Equal((HttpStatusCode.OK, chat), (partner.Status, partner.Text("conversationId")));
        Assert.Null(partner.Body!["request"]);
    }

    [Theory]
    [InlineData("""{}""", "recipientId:REQUIRED", "intro:REQUIRED")]
    [InlineData("""{"recipientId":"anna","intro":"Too short"}""", "recipientId:NOT_SUPPORTED", "intro:TOO_SHORT")]
    [InlineData("""{"recipientId":"b\u0000n","intro":"With a \u0000 character"}""", "recipientId:NOT_SUPPORTED", "intro:NOT_SUPPORTED")]
    public async Task Every_wrong_field_is_named(string body, params string[] expected)
    {
        await SavePeopleAsync("anna", "ben");

        var answer = await CallAsync("anna", HttpMethod.Post, Path, JsonNode.Parse(body));

        AssertFails(answer, HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.Equal(expected, Errors(answer));
    }

    [Fact]
    public async Task Introduction_of_300_emoji_is_saved_and_301_are_too_long()
    {
        await SavePeopleAsync("anna", "ben");
        var longest = string.Concat(Enumerable.Repeat("😀", 300));

        Assert.Equal(["intro:TOO_LONG"], Errors(await SendAsync("anna", "ben", longest + "!")));
        Assert.Equal(longest, (await SendAsync("anna", "ben", longest)).Text("intro"));
    }

    [Theory]
    [InlineData("", "box:REQUIRED")]
    [InlineData("box=INCOMING", "box:NOT_SUPPORTED")]
    [InlineData("box=incoming&box=outgoing", "box:TOO_MANY")]
    [InlineData("box=incoming&cursor=broken", "cursor:NOT_SUPPORTED")]
    [InlineData("box=incoming&cursor=a&cursor=b", "cursor:TOO_MANY")]
    [InlineData("box=x&cursor=broken", "box:NOT_SUPPORTED", "cursor:NOT_SUPPORTED")]
    public async Task Every_wrong_list_parameter_is_named(string query, params string[] expected)
    {
        var answer = await CallAsync("anna", HttpMethod.Get, $"{Path}?{query}");

        AssertFails(answer, HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.Equal(expected, Errors(answer));
    }

    [Fact]
    public async Task Person_without_a_profile_has_empty_lists_and_cannot_send()
    {
        await SavePeopleAsync("ben");

        AssertFails(await SendAsync("nobody", "ben"), HttpStatusCode.NotFound, "PROFILE_REQUIRED");
        Assert.Empty((await ListAsync("nobody", "incoming")).Ids);
        Assert.Equal(0, await OpenRequestsAsync("nobody"));
    }

    [Theory]
    [InlineData("incoming")]
    [InlineData("outgoing")]
    public async Task Pages_have_every_request_once_the_newest_first_with_a_constant_number_of_queries(string box)
    {
        await SavePeopleAsync("anna");
        var expected = new List<string>();
        foreach (var number in Enumerable.Range(1, 45))
        {
            await SaveAsync($"person-{number}");
            expected.Insert(0, box == "incoming" ? await RequestAsync($"person-{number}", "anna") : await RequestAsync("anna", $"person-{number}"));
        }

        // Equal times, also at the borders of pages: then the greater ID comes first.
        await ExecuteAsync("UPDATE chat_requests SET created_at = date_trunc('day', created_at), expires_at = date_trunc('day', created_at) + interval '336 hours'");
        expected = [.. expected.OrderByDescending(id => id, StringComparer.Ordinal)];
        // The first cursor of an instance also reads the encryption keys.
        await ListAsync("anna", box);
        var pages = new List<List<string>>();
        string? cursor = null;
        do
        {
            Api.Logs.Clear();
            var page = await CallAsync("anna", HttpMethod.Get, $"{Path}?box={box}&cursor={cursor}");
            Assert.Equal(3, CountQueries());
            Assert.Equal(45, (int)page.Body!["totalCount"]!);
            pages.Add(page.Ids);
            cursor = page.Text("nextCursor");
        }
        while (cursor is not null && pages.Count < 10);

        Assert.Equal([20, 20, 5], pages.Select(page => page.Count));
        Assert.Equal(expected, pages.SelectMany(page => page));
    }

    [Fact]
    public async Task Cursor_works_only_for_its_person_and_its_box()
    {
        await SavePeopleAsync("anna");
        foreach (var number in Enumerable.Range(1, 21))
        {
            await SaveAsync($"person-{number}");
            await RequestAsync($"person-{number}", "anna");
        }

        var cursor = (await ListAsync("anna", "incoming")).Text("nextCursor");

        Assert.Single((await CallAsync("anna", HttpMethod.Get, $"{Path}?box=incoming&cursor={cursor}")).Ids);
        Assert.Equal(["cursor:NOT_SUPPORTED"], Errors(await CallAsync("anna", HttpMethod.Get, $"{Path}?box=outgoing&cursor={cursor}")));
        Assert.Equal(["cursor:NOT_SUPPORTED"], Errors(await CallAsync("ben", HttpMethod.Get, $"{Path}?box=incoming&cursor={cursor}")));
    }

    [Theory]
    [InlineData("GET", Path + "?box=incoming")]
    [InlineData("POST", Path)]
    [InlineData("POST", Path + "/0198b0a0-0000-7000-8000-000000000000/accept")]
    [InlineData("GET", "/v1/me/counters")]
    public async Task Requests_need_sign_in(string method, string address)
    {
        using var client = Api.CreateClient();
        using var message = new HttpRequestMessage(new HttpMethod(method), address);

        using var response = await client.SendAsync(message, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Theory]
    [InlineData("INSERT INTO chat_requests (id, sender_id, recipient_id, intro, status, created_at, expires_at) VALUES (gen_random_uuid(), 'ben', 'anna', 'Long enough text', 'PENDING', now(), now() + interval '336 hours')", "ix_chat_requests_open_pair")]
    [InlineData("INSERT INTO chat_requests (id, sender_id, recipient_id, intro, status, created_at, expires_at) VALUES (gen_random_uuid(), 'ben', 'ben', 'Long enough text', 'DECLINED', now(), now() + interval '336 hours')", "ck_chat_requests_people")]
    [InlineData("UPDATE chat_requests SET intro = 'Too short'", "ck_chat_requests_intro")]
    [InlineData("UPDATE chat_requests SET intro = repeat('a', 301)", "ck_chat_requests_intro")]
    [InlineData("UPDATE chat_requests SET status = 'OTHER'", "ck_chat_requests_status")]
    [InlineData("UPDATE chat_requests SET status = 'ACCEPTED'", "ck_chat_requests_conversation_id")]
    [InlineData("UPDATE chat_requests SET expires_at = expires_at + interval '1 second'", "ck_chat_requests_expires_at")]
    [InlineData("INSERT INTO conversations (id, kind, user_low_id, user_high_id, last_seq, created_at) VALUES (gen_random_uuid(), 'DIRECT', 'carl', 'dora', 0, now())", "ix_conversations_user_low_id_user_high_id")]
    [InlineData("INSERT INTO conversations (id, kind, user_low_id, user_high_id, last_seq, created_at) VALUES (gen_random_uuid(), 'DIRECT', 'dora', 'carl', 0, now())", "ck_conversations_pair")]
    [InlineData("INSERT INTO conversations (id, kind, last_seq, created_at) VALUES (gen_random_uuid(), 'DIRECT', 0, now())", "ck_conversations_kind")]
    [InlineData("INSERT INTO conversations (id, kind, last_seq, created_at) VALUES (gen_random_uuid(), 'GROUP', 0, now())", "ck_conversations_kind")]
    [InlineData("UPDATE conversations SET title = 'Title'", "ck_conversations_kind")]
    [InlineData("UPDATE conversation_members SET role = 'OWNER'", "ck_conversation_members_role")]
    [InlineData("UPDATE conversation_members SET kind = 'GROUP', role = 'OWNER'", "ix_conversation_members_owner")]
    [InlineData("UPDATE conversation_members SET kind = 'GROUP'", "fk_conversation_members_conversations_conversation_id_kind")]
    public async Task Database_rejects_what_the_rules_forbid(string sql, string constraint)
    {
        await SavePeopleAsync("anna", "ben", "carl", "dora");
        await AcceptAsync("dora", await RequestAsync("carl", "dora"));
        await ExecuteAsync("DELETE FROM chat_requests");
        await RequestAsync("anna", "ben");

        var error = await Assert.ThrowsAsync<PostgresException>(() => ExecuteAsync(sql));

        Assert.Equal(constraint, error.ConstraintName);
    }

    [Fact]
    public async Task Logs_have_no_introduction_and_no_name_at_the_most_detailed_level()
    {
        const string secret = "do-not-log-this-introduction";
        await SavePeopleAsync("anna", "ben", "carl");
        await using var connection = Api.CreateHubConnection(CoreApi.Key.Sign(new() { UserId = "ben" }));
        await connection.StartAsync(TestContext.Current.CancellationToken);
        var id = (await SendAsync("anna", "ben", secret)).Text("id")!;
        await SendAsync("anna", "ben", secret);
        await SendAsync("anna", "ben", secret + '\u202E');
        await ListAsync("ben", "incoming");
        await ListAsync("anna", "outgoing");
        await AcceptAsync("ben", id);
        await DeclineAsync("carl", (await SendAsync("ben", "carl", secret)).Text("id")!);

        var logs = Api.Logs.GetSnapshot()
            .Select(record => $"{record.Message} {record.Exception} {string.Join(' ', record.StructuredState ?? [])}")
            .ToList();

        Assert.Contains(logs, log => log.Contains("INSERT INTO chat_requests", StringComparison.Ordinal));
        Assert.DoesNotContain(logs, log => log.Contains(secret, StringComparison.Ordinal) || log.Contains("Name of", StringComparison.Ordinal));
    }

    private int CountQueries() =>
        Api.Logs.GetSnapshot().Count(record => record.Message.StartsWith("Executed DbCommand", StringComparison.Ordinal));

    private async Task<int> OpenRequestsAsync(string userId)
    {
        var answer = await CallAsync(userId, HttpMethod.Get, "/v1/me/counters");
        Assert.Equal(HttpStatusCode.OK, answer.Status);
        return (int)answer.Body!["openRequests"]!;
    }

    private static IEnumerable<string> Errors(Answer answer) =>
        answer.Body!["errors"]!.AsArray().Select(error => $"{error!["field"]}:{error["reason"]}");
}
