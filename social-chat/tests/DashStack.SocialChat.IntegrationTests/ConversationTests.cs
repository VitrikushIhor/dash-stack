using System.Net;
using System.Text.Json.Nodes;
using Npgsql;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class ConversationTests(PostgresServer server, CoreApi coreApi)
    : RequestTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    private const string Chats = "/v1/conversations";
    private const string UnknownId = "0198b0a0-0000-7000-8000-000000000000";

    [Fact]
    public async Task Both_people_see_an_accepted_chat_with_the_introduction_as_its_only_message()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenAsync("anna", "ben");

        var mine = Assert.Single((await ChatsAsync("anna")).Body!["items"]!.AsArray())!;
        var theirs = Assert.Single((await ChatsAsync("ben")).Body!["items"]!.AsArray())!;
        var history = await MessagesAsync("ben", chat);

        Assert.Equal(["id", "kind", "lastMessage", "partner", "title", "updatedAt"], Names(mine));
        Assert.Equal((chat, "DIRECT", null), ((string?)mine["id"], (string?)mine["kind"], (string?)mine["title"]));
        Assert.Equal(("ben", "Name of ben"), ((string?)mine["partner"]!["userId"], (string?)mine["partner"]!["displayName"]));
        Assert.Equal("anna", (string?)theirs["partner"]!["userId"]);

        var message = Assert.Single(history.Body!["items"]!.AsArray())!;
        Assert.Equal(["body", "clientMessageId", "conversationId", "createdAt", "id", "kind", "senderId", "seq"], Names(message));
        Assert.Equal((chat, 1, "TEXT", "anna", Intro), ((string?)message["conversationId"], (int)message["seq"]!, (string?)message["kind"], (string?)message["senderId"], (string?)message["body"]));
        Assert.Null(message["clientMessageId"]);
        Assert.False((bool)history.Body["hasMore"]!);
        Assert.True(JsonNode.DeepEquals(message, mine["lastMessage"]) && JsonNode.DeepEquals(message, theirs["lastMessage"]));
        Assert.Equal((string?)message["createdAt"], (string?)mine["updatedAt"]);
    }

    [Fact]
    public async Task One_chat_is_the_same_as_in_the_list()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenAsync("anna", "ben");

        var one = await CallAsync("anna", HttpMethod.Get, $"{Chats}/{chat}");

        Assert.Equal(HttpStatusCode.OK, one.Status);
        Assert.True(JsonNode.DeepEquals(one.Body, (await ChatsAsync("anna")).Body!["items"]![0]), one.ToString());
    }

    [Fact]
    public async Task Chat_with_a_new_message_moves_to_the_top()
    {
        await SavePeopleAsync("anna", "ben", "carl", "dora");
        var first = await OpenAsync("anna", "ben");
        var second = await OpenAsync("anna", "carl");
        var third = await OpenAsync("dora", "anna");
        Assert.Equal([third, second, first], (await ChatsAsync("anna")).Ids);

        await AddMessagesAsync(first, "ben", 1);

        var list = await ChatsAsync("anna");
        Assert.Equal([first, third, second], list.Ids);
        Assert.Equal((2, "Message 2", "ben"), ((int)list.Body!["items"]![0]!["lastMessage"]!["seq"]!, (string?)list.Body["items"]![0]!["lastMessage"]!["body"], (string?)list.Body["items"]![0]!["lastMessage"]!["senderId"]));
    }

    [Fact]
    public async Task Pages_have_every_chat_once_with_a_constant_number_of_queries()
    {
        var chats = await StoreChatsAsync("anna", 45);
        // The chats 10 to 30 have equal times, also at the borders of pages: then the greater ID comes first.
        await ExecuteAsync(
            """
            UPDATE conversations
            SET last_message_at = '2027-01-01Z'::timestamptz + n * interval '1 minute'
            FROM (SELECT id AS chat, CASE WHEN substr(user_high_id, 8)::int BETWEEN 10 AND 30 THEN 20 ELSE substr(user_high_id, 8)::int END AS n FROM conversations) AS places
            WHERE id = chat
            """);
        string[] expected =
        [
            .. Enumerable.Reverse(chats[30..]),
            .. chats[9..30].OrderByDescending(id => id, StringComparer.Ordinal),
            .. Enumerable.Reverse(chats[..9]),
        ];
        // The first cursor of an instance also reads the encryption keys.
        await ChatsAsync("anna");

        var pages = new List<Answer>();
        do
        {
            Api.Logs.Clear();
            pages.Add(await ChatsAsync("anna", $"cursor={pages.LastOrDefault()?.Text("nextCursor")}"));
            Assert.Equal(2, CountQueries());
        }
        while (pages[^1].Text("nextCursor") is not null && pages.Count < 10);

        Assert.Equal([20, 20, 5], pages.Select(page => page.Ids.Count));
        Assert.Equal(expected, pages.SelectMany(page => page.Ids));
        Assert.All(pages.SelectMany(page => page.Body!["items"]!.AsArray()), chat => Assert.NotNull(chat!["partner"]));
    }

    [Theory]
    [InlineData(20, false)]
    [InlineData(21, true)]
    public async Task Cursor_is_there_only_when_there_are_more_chats(int count, bool hasNext)
    {
        await StoreChatsAsync("anna", count);

        var page = await ChatsAsync("anna");

        Assert.Equal((20, hasNext), (page.Ids.Count, page.Text("nextCursor") is not null));
    }

    [Fact]
    public async Task Chat_that_moves_while_I_read_the_pages_hides_no_other_chat_and_is_not_there_twice()
    {
        var chats = await StoreChatsAsync("anna", 30);
        chats.Reverse();
        var first = await ChatsAsync("anna");

        // One from the page that I have and one from the page that I do not have yet.
        await AddMessagesAsync(chats[5], "anna", 1);
        await AddMessagesAsync(chats[25], "anna", 1);
        var second = await ChatsAsync("anna", $"cursor={first.Text("nextCursor")}");

        Assert.Equal(chats[..20], first.Ids);
        Assert.Equal(chats[20..].Where(chat => chat != chats[25]), second.Ids);
        Assert.Equal([chats[25], chats[5]], (await ChatsAsync("anna")).Ids[..2]);
    }

    [Fact]
    public async Task Kind_filters_the_list_and_a_group_has_a_title_and_no_partner()
    {
        await SavePeopleAsync("anna", "ben");
        var direct = await OpenAsync("anna", "ben");
        var group = await StoreGroupAsync("Film club", ("anna", 0), ("ben", 0));

        Assert.Equal([group, direct], (await ChatsAsync("anna")).Ids);
        Assert.Equal([group, direct], (await ChatsAsync("anna", "kind=")).Ids);
        Assert.Equal([direct], (await ChatsAsync("anna", "kind=DIRECT")).Ids);
        var row = Assert.Single((await ChatsAsync("anna", "kind=GROUP")).Body!["items"]!.AsArray())!;
        Assert.Equal((group, "GROUP", "Film club"), ((string?)row["id"], (string?)row["kind"], (string?)row["title"]));
        Assert.Null(row["partner"]);
    }

    [Fact]
    public async Task Cursor_works_only_for_its_person_and_its_kind()
    {
        await StoreChatsAsync("anna", 21);
        var all = (await ChatsAsync("anna")).Text("nextCursor");
        var direct = (await ChatsAsync("anna", "kind=DIRECT")).Text("nextCursor");

        Assert.Single((await ChatsAsync("anna", $"kind=DIRECT&cursor={direct}")).Ids);
        Assert.Equal(["cursor:NOT_SUPPORTED"], Errors(await ChatsAsync("anna", $"cursor={direct}")));
        Assert.Equal(["cursor:NOT_SUPPORTED"], Errors(await ChatsAsync("anna", $"kind=DIRECT&cursor={all}")));
        Assert.Equal(["cursor:NOT_SUPPORTED"], Errors(await ChatsAsync("person-1", $"cursor={all}")));
    }

    [Fact]
    public async Task Cursor_of_another_list_is_not_supported()
    {
        await SaveAsync("anna");
        foreach (var number in Enumerable.Range(1, 21))
        {
            await SaveAsync($"person-{number}");
            await StoreAsync("anna", $"person-{number}");
        }

        var requests = (await ListAsync("anna", "outgoing")).Text("nextCursor");

        Assert.NotNull(requests);
        Assert.Equal(["cursor:NOT_SUPPORTED"], Errors(await ChatsAsync("anna", $"cursor={requests}")));
    }

    [Theory]
    [InlineData("kind=direct", "kind:NOT_SUPPORTED")]
    [InlineData("kind=0", "kind:NOT_SUPPORTED")]
    [InlineData("kind=DIRECT&kind=GROUP", "kind:TOO_MANY")]
    [InlineData("cursor=broken", "cursor:NOT_SUPPORTED")]
    [InlineData("cursor=a&cursor=b", "cursor:TOO_MANY")]
    [InlineData("kind=x&cursor=broken", "kind:NOT_SUPPORTED", "cursor:NOT_SUPPORTED")]
    public async Task Every_wrong_list_parameter_is_named(string query, params string[] expected)
    {
        var answer = await ChatsAsync("anna", query);

        AssertFails(answer, HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.Equal(expected, Errors(answer));
    }

    [Fact]
    public async Task Chat_stays_when_the_partner_hides_or_loses_the_profile()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenAsync("ben", "anna");
        await SaveAsync("ben", isDiscoverable: false);
        Assert.Equal("Name of ben", (string?)(await ChatsAsync("anna")).Body!["items"]![0]!["partner"]!["displayName"]);

        await ExecuteAsync("DELETE FROM profiles WHERE user_id = 'ben'; UPDATE messages SET body = NULL WHERE sender_id = 'ben'");

        foreach (var row in new[] { (await ChatsAsync("anna")).Body!["items"]![0]!, (await CallAsync("anna", HttpMethod.Get, $"{Chats}/{chat}")).Body! })
        {
            Assert.Equal((chat, "DIRECT"), ((string?)row["id"], (string?)row["kind"]));
            Assert.Null(row["partner"]);
        }

        var message = Assert.Single((await MessagesAsync("anna", chat)).Body!["items"]!.AsArray())!;
        Assert.Equal(("ben", null), ((string?)message["senderId"], (string?)message["body"]));
    }

    [Fact]
    public async Task Chat_without_messages_is_sorted_by_its_creation()
    {
        await StoreChatsAsync("anna", 3);
        await ExecuteAsync("DELETE FROM messages WHERE body = 'Hello 2'; UPDATE conversations SET last_seq = 0, last_message_at = NULL, created_at = last_message_at WHERE user_high_id = 'person-2'");

        var list = await ChatsAsync("anna");
        var empty = list.Body!["items"]![1]!;
        var history = await MessagesAsync("anna", list.Ids[1]);

        Assert.Equal(["person-3", "person-2", "person-1"], list.Body["items"]!.AsArray().Select(chat => (string?)chat!["partner"]!["userId"]));
        Assert.Null(empty["lastMessage"]);
        Assert.NotNull(empty["updatedAt"]);
        Assert.Equal((0, false), (history.Body!["items"]!.AsArray().Count, (bool)history.Body["hasMore"]!));
    }

    [Fact]
    public async Task Person_without_a_chat_has_an_empty_list()
    {
        var list = await ChatsAsync("nobody");

        Assert.Equal(HttpStatusCode.OK, list.Status);
        Assert.Empty(list.Ids);
        Assert.Null(list.Text("nextCursor"));
    }

    [Theory]
    [InlineData("", 82, 131, true)]
    [InlineData("beforeSeq=&afterSeq=", 82, 131, true)]
    [InlineData("beforeSeq=82", 32, 81, true)]
    [InlineData("beforeSeq=52", 2, 51, true)]
    [InlineData("beforeSeq=51", 1, 50, false)]
    [InlineData("beforeSeq=2", 1, 1, false)]
    [InlineData("beforeSeq=1", 1, 0, false)]
    [InlineData("beforeSeq=0", 1, 0, false)]
    [InlineData("beforeSeq=9223372036854775807", 82, 131, true)]
    [InlineData("afterSeq=0", 1, 50, true)]
    [InlineData("afterSeq=80", 81, 130, true)]
    [InlineData("afterSeq=81", 82, 131, false)]
    [InlineData("afterSeq=130", 131, 131, false)]
    [InlineData("afterSeq=131", 1, 0, false)]
    [InlineData("afterSeq=9223372036854775807", 1, 0, false)]
    public async Task History_page_has_50_messages_next_to_the_given_one_the_oldest_first(string query, int first, int last, bool hasMore)
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenAsync("anna", "ben");
        await AddMessagesAsync(chat, "ben", 130);

        var page = await MessagesAsync("anna", chat, query);

        Assert.Equal(Enumerable.Range(first, last - first + 1).Select(seq => (long)seq), Seqs(page));
        Assert.Equal(hasMore, (bool)page.Body!["hasMore"]!);
    }

    [Theory]
    [InlineData("beforeSeq")]
    [InlineData("afterSeq")]
    public async Task Pages_in_both_directions_have_every_message_once(string direction)
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenAsync("anna", "ben");
        await AddMessagesAsync(chat, "ben", 149);
        var seqs = new List<long>();
        var pages = 0;
        bool hasMore;

        do
        {
            var isBefore = direction == "beforeSeq";
            var page = await MessagesAsync("anna", chat, $"{direction}={(isBefore ? seqs.FirstOrDefault(151) : seqs.LastOrDefault())}");
            seqs.InsertRange(isBefore ? 0 : seqs.Count, Seqs(page));
            hasMore = (bool)page.Body!["hasMore"]!;
        }
        while (hasMore && ++pages < 10);

        Assert.Equal(Enumerable.Range(1, 150).Select(seq => (long)seq), seqs);
        Assert.Equal(2, pages);
    }

    [Fact]
    public async Task Reading_missed_messages_while_others_arrive_has_no_gap_and_no_duplicate()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenAsync("anna", "ben");
        var writing = Task.WhenAll(Enumerable.Range(0, 4).Select(async _ =>
        {
            for (var number = 0; number < 50; number++)
            {
                await AddMessagesAsync(chat, "ben", 1);
            }
        }));

        var seqs = new List<long>();
        await Eventually.IsTrueAsync(async () =>
        {
            seqs.AddRange(Seqs(await MessagesAsync("anna", chat, $"afterSeq={seqs.LastOrDefault()}")));
            return seqs.Count >= 201;
        });
        await writing;

        Assert.Equal(Enumerable.Range(1, 201).Select(seq => (long)seq), seqs);
    }

    [Theory]
    [InlineData("beforeSeq=5&afterSeq=5", "beforeSeq:NOT_SUPPORTED", "afterSeq:NOT_SUPPORTED")]
    [InlineData("beforeSeq=-1", "beforeSeq:NOT_SUPPORTED")]
    [InlineData("afterSeq=1.5", "afterSeq:NOT_SUPPORTED")]
    [InlineData("afterSeq=%201", "afterSeq:NOT_SUPPORTED")]
    [InlineData("afterSeq=0%00", "afterSeq:NOT_SUPPORTED")]
    [InlineData("afterSeq=9223372036854775808", "afterSeq:NOT_SUPPORTED")]
    [InlineData("afterSeq=1&afterSeq=2", "afterSeq:TOO_MANY")]
    [InlineData("beforeSeq=x&afterSeq=1&afterSeq=2", "beforeSeq:NOT_SUPPORTED", "afterSeq:TOO_MANY")]
    public async Task Every_wrong_history_parameter_is_named_to_members_and_strangers(string query, params string[] expected)
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenAsync("anna", "ben");

        var answer = await MessagesAsync("anna", chat, query);

        AssertFails(answer, HttpStatusCode.BadRequest, "VALIDATION_FAILED");
        Assert.Equal(expected, Errors(answer));
        Assert.Equal(answer.ToString(), (await MessagesAsync("stranger", chat, query)).ToString());
        Assert.Equal(answer.ToString(), (await MessagesAsync("anna", UnknownId, query)).ToString());
    }

    [Theory]
    [InlineData("")]
    [InlineData("/messages")]
    [InlineData("/messages?afterSeq=0")]
    public async Task Stranger_cannot_tell_a_chat_from_an_unknown_one(string address)
    {
        await SavePeopleAsync("anna", "ben", "carl");
        var chat = await OpenAsync("anna", "ben");

        Api.Logs.Clear();
        var foreign = await CallAsync("carl", HttpMethod.Get, $"{Chats}/{chat}{address}");
        var queries = CountQueries();
        Api.Logs.Clear();
        var unknown = await CallAsync("carl", HttpMethod.Get, $"{Chats}/{UnknownId}{address}");

        AssertFails(foreign, HttpStatusCode.NotFound, "NOT_FOUND");
        Assert.Equal(foreign.ToString(), unknown.ToString());
        Assert.Equal((1, 1), (queries, CountQueries()));
        Assert.Equal(foreign.ToString(), (await CallAsync("carl", HttpMethod.Get, $"{Chats}/not-an-id{address}")).ToString());
        Assert.Empty((await ChatsAsync("carl")).Ids);
    }

    [Theory]
    [InlineData("")]
    [InlineData("afterSeq=0")]
    [InlineData("afterSeq=2")]
    [InlineData("beforeSeq=100")]
    public async Task Member_reads_only_messages_after_joining(string query)
    {
        var group = await StoreGroupAsync("Film club", ("anna", 0), ("ben", 3));
        await AddMessagesAsync(group, "anna", 5);

        Assert.Equal([4L, 5L], Seqs(await MessagesAsync("ben", group, query)));
        Assert.Empty(Seqs(await MessagesAsync("ben", group, "beforeSeq=4")));
    }

    [Fact]
    public async Task Member_who_just_joined_does_not_see_the_last_message_in_the_list()
    {
        var group = await StoreGroupAsync("Film club", ("anna", 0), ("ben", 5));
        await AddMessagesAsync(group, "anna", 5);

        Assert.Equal(5, (int)(await ChatsAsync("anna")).Body!["items"]![0]!["lastMessage"]!["seq"]!);
        Assert.Null((await ChatsAsync("ben")).Body!["items"]![0]!["lastMessage"]);
    }

    [Fact]
    public async Task System_message_is_in_the_history()
    {
        var group = await StoreGroupAsync("Film club", ("anna", 0));
        await ExecuteAsync(
            $"""
            INSERT INTO messages (id, conversation_id, seq, kind, created_at) VALUES (gen_random_uuid(), '{group}', 1, 'SYSTEM', now());
            UPDATE conversations SET last_seq = 1, last_message_at = now() WHERE id = '{group}'
            """);

        var message = Assert.Single((await MessagesAsync("anna", group)).Body!["items"]!.AsArray())!;

        Assert.Equal(("SYSTEM", null, null), ((string?)message["kind"], (string?)message["senderId"], (string?)message["body"]));
    }

    [Theory]
    [InlineData(Chats)]
    [InlineData(Chats + "/" + UnknownId)]
    [InlineData(Chats + "/" + UnknownId + "/messages")]
    public async Task Chats_need_sign_in(string address)
    {
        using var client = Api.CreateClient();

        using var response = await client.GetAsync(address, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Theory]
    [InlineData("UPDATE messages SET seq = 1", "ix_messages_conversation_id_seq")]
    [InlineData("UPDATE messages SET client_message_id = '0198b0a0-0000-7000-8000-000000000000'", "ix_messages_conversation_id_sender_id_client_message_id")]
    [InlineData("UPDATE messages SET seq = 0 WHERE seq = 1", "ck_messages_seq")]
    [InlineData("UPDATE messages SET kind = 'OTHER'", "ck_messages_kind")]
    [InlineData("UPDATE messages SET sender_id = NULL", "ck_messages_kind")]
    [InlineData("UPDATE messages SET kind = 'SYSTEM', client_message_id = gen_random_uuid()", "ck_messages_kind")]
    [InlineData("UPDATE messages SET body = ''", "ck_messages_body")]
    [InlineData("UPDATE messages SET body = ' a'", "ck_messages_body")]
    [InlineData("UPDATE messages SET body = repeat('a', 2001)", "ck_messages_body")]
    [InlineData("UPDATE messages SET conversation_id = gen_random_uuid()", "fk_messages_conversations_conversation_id")]
    [InlineData("UPDATE conversations SET last_seq = 0", "ck_conversations_last_message_at")]
    [InlineData("UPDATE conversations SET last_message_at = NULL", "ck_conversations_last_message_at")]
    public async Task Database_rejects_what_the_rules_forbid(string sql, string constraint)
    {
        await SavePeopleAsync("anna", "ben");
        await AddMessagesAsync(await OpenAsync("anna", "ben"), "anna", 1);

        var error = await Assert.ThrowsAsync<PostgresException>(() => ExecuteAsync(sql));

        Assert.Equal(constraint, error.ConstraintName);
    }

    [Fact]
    public async Task Logs_have_no_message_text_at_the_most_detailed_level()
    {
        const string secret = "do-not-log-this-message";
        await SavePeopleAsync("anna", "ben");
        var chat = (await AcceptAsync("ben", (await SendAsync("anna", "ben", secret)).Text("id")!)).Text("conversationId")!;
        Assert.Contains(secret, (await ChatsAsync("anna")).ToString(), StringComparison.Ordinal);
        Assert.Contains(secret, (await MessagesAsync("ben", chat)).ToString(), StringComparison.Ordinal);

        var logs = Api.Logs.GetSnapshot()
            .Select(record => $"{record.Message} {record.Exception} {string.Join(' ', record.StructuredState ?? [])}")
            .ToList();

        Assert.Contains(logs, log => log.Contains("INSERT INTO messages", StringComparison.Ordinal));
        Assert.DoesNotContain(logs, log => log.Contains(secret, StringComparison.Ordinal));
    }

    private Task<Answer> ChatsAsync(string userId, string query = "") => CallAsync(userId, HttpMethod.Get, $"{Chats}?{query}");

    private Task<Answer> MessagesAsync(string userId, string chat, string query = "") =>
        CallAsync(userId, HttpMethod.Get, $"{Chats}/{chat}/messages?{query}");

    private static IEnumerable<long> Seqs(Answer page) => page.Body!["items"]!.AsArray().Select(message => (long)message!["seq"]!);

    private static IEnumerable<string> Names(JsonNode node) => node.AsObject().Select(property => property.Key).Order(StringComparer.Ordinal);

    private async Task<string> OpenAsync(string from, string to) =>
        (await AcceptAsync(to, await RequestAsync(from, to))).Text("conversationId")!;

    /// <summary>Adds messages like a sender must do it: the row of the chat is locked until the commit.</summary>
    private Task<object?> AddMessagesAsync(string chat, string senderId, int count) => ExecuteAsync(
        $"""
        WITH chat AS (
            UPDATE conversations SET last_seq = last_seq + {count}, last_message_at = clock_timestamp() WHERE id = '{chat}' RETURNING id, last_seq - {count} AS old_seq
        )
        INSERT INTO messages (id, conversation_id, seq, kind, sender_id, client_message_id, body, created_at)
        SELECT gen_random_uuid(), id, old_seq + n, 'TEXT', '{senderId}', gen_random_uuid(), 'Message ' || old_seq + n, clock_timestamp()
        FROM chat, generate_series(1, {count}) AS n
        """);

    /// <summary>Chats with person-1, person-2 and so on, each with one message a minute after the one before.</summary>
    private async Task<List<string>> StoreChatsAsync(string userId, int count)
    {
        await SavePeopleAsync([userId, .. Enumerable.Range(1, count).Select(number => $"person-{number}")]);
        var ids = (string)(await ExecuteAsync(
            $"""
            WITH chats AS (
                INSERT INTO conversations (id, kind, user_low_id, user_high_id, last_seq, last_message_at, created_at)
                SELECT gen_random_uuid(), 'DIRECT', '{userId}', 'person-' || n, 1, now() - interval '1 day' + n * interval '1 minute', now() - interval '2 days'
                FROM generate_series(1, {count}) AS n
                RETURNING *
            ), members AS (
                INSERT INTO conversation_members (conversation_id, user_id, kind, role, joined_seq, last_read_seq)
                SELECT id, unnest(ARRAY[user_low_id, user_high_id]), 'DIRECT', 'MEMBER', 0, 0 FROM chats
            ), texts AS (
                INSERT INTO messages (id, conversation_id, seq, kind, sender_id, body, created_at)
                SELECT gen_random_uuid(), id, 1, 'TEXT', user_low_id, 'Hello ' || substr(user_high_id, 8), last_message_at FROM chats
            )
            SELECT string_agg(id::text, ',' ORDER BY last_message_at) FROM chats
            """))!;
        return [.. ids.Split(',')];
    }

    private async Task<string> StoreGroupAsync(string title, params (string UserId, int JoinedSeq)[] members) => (string)(await ExecuteAsync(
        $"""
        WITH chat AS (
            INSERT INTO conversations (id, kind, title, last_seq, created_at) VALUES (gen_random_uuid(), 'GROUP', '{title}', 0, now()) RETURNING id
        ), people AS (
            INSERT INTO conversation_members (conversation_id, user_id, kind, role, joined_seq, last_read_seq)
            SELECT id, user_id, 'GROUP', 'MEMBER', joined_seq, 0
            FROM chat, (VALUES {string.Join(", ", members.Select(member => $"('{member.UserId}', {member.JoinedSeq})"))}) AS people (user_id, joined_seq)
        )
        SELECT id::text FROM chat
        """))!;
}
