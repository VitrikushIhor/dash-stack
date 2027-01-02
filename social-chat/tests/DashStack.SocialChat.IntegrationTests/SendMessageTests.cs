using System.Net;
using System.Text.Json.Nodes;
using DashStack.SocialChat.Api.Hubs;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class SendMessageTests(PostgresServer server, CoreApi coreApi)
    : RequestTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    private const string Secret = "do-not-log-this-message";
    private const string UnknownId = "0198b0a0-0000-7000-8000-000000000000";

    private static readonly Dictionary<string, string> NoLimit = new() { ["Limits:MessagesPerTenSeconds"] = "100000" };

    private static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Every_tab_of_both_people_gets_the_saved_message_and_a_stranger_gets_nothing()
    {
        await SavePeopleAsync("anna", "ben", "carl");
        var chat = await OpenChatAsync("anna", "ben");
        var other = await OpenChatAsync("ben", "carl");
        await SaveAsync("ben", isDiscoverable: false);
        await using var sender = await OpenTabAsync("anna");
        await using var anna2 = await OpenTabAsync("anna");
        await using var ben1 = await OpenTabAsync("ben");
        await using var ben2 = await OpenTabAsync("ben");
        await using var carl = await OpenTabAsync("carl");
        var id = ChatTab.NewId();

        var message = await sender.WriteAsync(chat, "  <b>Hi</b>\n😀 ", id);
        var last = await ben1.WriteAsync(other, "For Carl");

        await WaitAsync(() => carl.Received.Count == 1 && ben1.Received.Count == 2 && ben2.Received.Count == 2
            && sender.Received.Count == 1 && anna2.Received.Count == 1);
        Assert.All([sender, anna2, ben1, ben2], tab => AssertSame(message, tab.Received.First()));
        AssertSame(last, carl.Received.Single());
        Assert.Equal(
            (chat, 2, "TEXT", "anna", id, "<b>Hi</b>\n😀"),
            ((string?)message["conversationId"], (int)message["seq"]!, (string?)message["kind"], (string?)message["senderId"], (string?)message["clientMessageId"], (string?)message["body"]));
        AssertSame(message, (await HistoryAsync("ben", chat))[1]);
        AssertSame(message, (await CallAsync("anna", HttpMethod.Get, $"/v1/conversations/{chat}")).Body!["lastMessage"]!);
    }

    [Fact]
    public async Task Fifty_parallel_messages_from_two_instances_have_no_gaps_and_follow_the_time()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await using var first = await StartAsync(NoLimit);
        await using var second = await StartAsync(NoLimit);
        var tabs = await Task.WhenAll(Enumerable.Range(0, 50).Select(number =>
            OpenTabAsync(number % 2 == 0 ? "anna" : "ben", number % 4 < 2 ? first : second)));

        var sent = await Task.WhenAll(tabs.Select((tab, number) => tab.WriteAsync(chat, $"Message {number}")));

        Assert.Equal(Enumerable.Range(2, 50), sent.Select(message => (int)message["seq"]!).Order());
        var history = (await HistoryAsync("anna", chat, "afterSeq=1")).ToList();
        Assert.Equal(50, history.Count);
        Assert.All(sent, message => AssertSame(message, history[(int)message["seq"]! - 2]));
        var times = history.Select(message => (DateTimeOffset)message["createdAt"]!).ToList();
        Assert.Equal(times.Order(), times);
        Assert.Equal(1, await CountAsync($"conversations WHERE last_seq = 51 AND last_message_at = (SELECT max(created_at) FROM messages WHERE conversation_id = '{chat}')"));
        await DisposeAsync(tabs);
    }

    [Fact]
    public async Task Parallel_repeats_on_two_instances_make_one_message_and_one_event()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await using var second = await StartAsync();
        await using var ben1 = await OpenTabAsync("ben");
        await using var ben2 = await OpenTabAsync("ben", second);
        var tabs = await Task.WhenAll(Enumerable.Range(0, 12).Select(number => OpenTabAsync("anna", number % 2 == 0 ? Api : second)));

        for (var round = 0; round < 3; round++)
        {
            var id = ChatTab.NewId();
            // 6 calls for each instance and round, so the limit of 20 is not reached.
            var sent = await Task.WhenAll(tabs.Select(tab => tab.WriteAsync(chat, "Only once", id)));
            Assert.All(sent, message => AssertSame(sent[0], message));
        }

        await ben1.WriteAsync(chat, "The end");
        await ben2.WriteAsync(chat, "The end");
        // There is no Redis yet, so the event goes only to the tabs of the instance that saved the message.
        await WaitAsync(() => IsEnd(ben1) && IsEnd(ben2));
        Assert.Equal([1, 2, 3, 4, 5, 6], (await HistoryAsync("ben", chat)).Select(message => (int)message["seq"]!));
        Assert.Equal([2, 3, 4, 5, 6], ben1.Received.Concat(ben2.Received).Select(message => (int)message["seq"]!).Order());
        await DisposeAsync(tabs);

        static bool IsEnd(ChatTab tab) => tab.Received.Any(message => (string?)message["body"] == "The end");
    }

    [Fact]
    public async Task Repeat_keeps_the_first_text_and_another_chat_or_person_can_use_the_same_id()
    {
        await SavePeopleAsync("anna", "ben", "carl");
        var chat = await OpenChatAsync("anna", "ben");
        var other = await OpenChatAsync("anna", "carl");
        await using var anna = await OpenTabAsync("anna");
        await using var ben = await OpenTabAsync("ben");
        var id = ChatTab.NewId();

        var first = await anna.WriteAsync(chat, "First", id);

        AssertSame(first, await anna.WriteAsync(chat, "Second", id.ToUpperInvariant()));
        Assert.Equal((2, "Other chat"), SeqAndBody(await anna.WriteAsync(other, "Other chat", id)));
        Assert.Equal((3, "Other person"), SeqAndBody(await ben.WriteAsync(chat, "Other person", id)));
    }

    [Theory]
    [InlineData(UnknownId, "Hi", "clientMessageId:REQUIRED", null)]
    [InlineData(UnknownId, "Hi", "clientMessageId:NOT_SUPPORTED", "not-an-id")]
    [InlineData(UnknownId, " \n ", "body:REQUIRED", UnknownId)]
    [InlineData(UnknownId, null, "body:REQUIRED", UnknownId)]
    [InlineData(UnknownId, "a\0b", "body:NOT_SUPPORTED", UnknownId)]
    [InlineData(null, null, "clientMessageId:REQUIRED,body:REQUIRED", "")]
    public async Task Every_wrong_field_is_named_before_the_chat_is_read(string? chat, string? body, string expected, string? id)
    {
        await using var anna = await OpenTabAsync("anna");
        Api.Logs.Clear();

        var reply = await anna.SendAsync(chat, body, id);

        Assert.Null(reply["message"]);
        Assert.Equal(("VALIDATION_FAILED", null), ((string?)reply["error"]!["code"], reply["error"]!["nextAttemptAt"]));
        Assert.Equal(expected, string.Join(',', reply["error"]!["errors"]!.AsArray().Select(error => $"{error!["field"]}:{error["reason"]}")));
        Assert.Equal(0, CountQueries());
    }

    [Fact]
    public async Task Text_has_up_to_2000_characters_after_trimming()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await using var anna = await OpenTabAsync("anna");
        var longest = string.Concat(Enumerable.Repeat("😀", 2000));

        Assert.Equal((2, longest), SeqAndBody(await anna.WriteAsync(chat, $" {longest}\n")));
        Assert.Equal((3, "a"), SeqAndBody(await anna.WriteAsync(chat, "a")));
        var tooLong = await anna.SendAsync(chat, longest + "a", ChatTab.NewId());
        Assert.Equal("TOO_LONG", (string?)tooLong["error"]!["errors"]![0]!["reason"]);
    }

    [Fact]
    public async Task Stranger_cannot_tell_a_chat_from_an_unknown_one_and_does_not_wait_for_it()
    {
        await SavePeopleAsync("anna", "ben", "carl");
        var chat = await OpenChatAsync("anna", "ben");
        await using var carl = await OpenTabAsync("carl");
        await using var hold = await LockAsync(chat);
        var answers = new List<(string Reply, int Queries)>();

        foreach (var id in new[] { chat, UnknownId, "not-an-id", "", null })
        {
            Api.Logs.Clear();
            var reply = await carl.SendAsync(id, "Hi", ChatTab.NewId()).WaitAsync(TimeSpan.FromSeconds(20), Cancellation);
            answers.Add((reply.ToJsonString(), CountQueries()));
        }

        Assert.All(answers, answer => Assert.Equal(("""{"message":null,"error":{"code":"NOT_FOUND","errors":[],"nextAttemptAt":null}}""", 1), answer));
        Assert.Equal(1, await CountAsync("messages"));
    }

    [Fact]
    public async Task Person_who_is_removed_while_the_message_waits_does_not_send_it()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await using var anna = await OpenTabAsync("anna");
        await using var hold = await LockAsync(chat);

        var sending = anna.SendAsync(chat, "Too late", ChatTab.NewId());
        await WaitForLockAsync();
        await hold.ExecuteAsync("DELETE FROM conversation_members WHERE user_id = 'anna'");
        await hold.CommitAsync();

        Assert.Equal("NOT_FOUND", (string?)(await sending)["error"]!["code"]);
        Assert.Equal(1, await CountAsync("messages"));
    }

    [Fact]
    public async Task Message_is_saved_when_the_tab_closes_before_the_answer()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await using var ben = await OpenTabAsync("ben");
        var anna = await OpenTabAsync("anna");
        await using var hold = await LockAsync(chat);

        var sending = anna.SendAsync(chat, "Bye", ChatTab.NewId());
        await WaitForLockAsync();
        await anna.DisposeAsync();
        await Assert.ThrowsAnyAsync<Exception>(() => sending);
        await hold.CommitAsync();

        await WaitAsync(() => ben.Received.Count == 1);
        Assert.Equal((2, "Bye"), SeqAndBody(ben.Received.Single()));
    }

    [Fact]
    public async Task Twenty_first_message_in_ten_seconds_waits_and_saved_ones_are_still_returned()
    {
        var time = new StoppedTime(DateTimeOffset.UtcNow);
        await using var api = await StartAsync(time: time);
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await using var anna = await OpenTabAsync("anna", api);
        await using var otherSession = await OpenTabAsync("anna", api, sessionId: "another-session");
        await using var ben = await OpenTabAsync("ben", api);
        var start = time.GetUtcNow();
        var id = ChatTab.NewId();
        var first = await anna.WriteAsync(chat, "Message 1", id);
        time.Advance(TimeSpan.FromSeconds(4));
        for (var number = 2; number <= 20; number++)
        {
            await (number % 2 == 0 ? anna : otherSession).WriteAsync(chat, $"Message {number}");
        }

        // An unknown chat also gets this answer, so it shows nothing.
        AssertLimited(await otherSession.SendAsync(chat, "Too fast", ChatTab.NewId()), start.AddSeconds(10));
        AssertLimited(await anna.SendAsync(UnknownId, "Too fast", ChatTab.NewId()), start.AddSeconds(10));
        for (var repeat = 3; repeat <= 20; repeat++)
        {
            AssertSame(first, await anna.WriteAsync(chat, "Message 1", id));
        }

        api.Logs.Clear();
        AssertLimited(await anna.SendAsync(chat, "Message 1", id), start.AddSeconds(10));
        Assert.DoesNotContain(api.Logs.GetSnapshot(), record => record.Message.StartsWith("Executing DbCommand", StringComparison.Ordinal));
        await ben.WriteAsync(chat, "I have my own limit");

        time.Advance(TimeSpan.FromSeconds(6) - TimeSpan.FromMilliseconds(1));
        AssertLimited(await anna.SendAsync(chat, "Too early", ChatTab.NewId()), start.AddSeconds(10));
        time.Advance(TimeSpan.FromMilliseconds(1));
        await anna.WriteAsync(chat, "Exactly in time");
        AssertLimited(await anna.SendAsync(chat, "Too fast", ChatTab.NewId()), start.AddSeconds(14));
        Assert.Equal(1 + 20 + 1 + 1, await CountAsync("messages"));
    }

    [Fact]
    public async Task Removed_person_gets_no_saved_message_above_the_limit()
    {
        await using var api = await StartAsync(
            new() { ["Limits:MessagesPerTenSeconds"] = "2" },
            new StoppedTime(DateTimeOffset.UtcNow));
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await using var anna = await OpenTabAsync("anna", api);
        var id = ChatTab.NewId();
        var first = await anna.WriteAsync(chat, "First", id);
        await anna.WriteAsync(chat, "Second");
        AssertSame(first, await anna.WriteAsync(chat, "First", id));

        await ExecuteAsync("DELETE FROM conversation_members WHERE user_id = 'anna'");
        var reply = await anna.SendAsync(chat, "First", id);

        Assert.Null(reply["message"]);
        Assert.Equal("RATE_LIMITED", (string?)reply["error"]!["code"]);
    }

    [Fact]
    public async Task Clock_of_another_instance_that_is_behind_does_not_move_the_chat_back()
    {
        var now = DateTimeOffset.UtcNow;
        await using var ahead = await StartAsync(time: new StoppedTime(now.AddMinutes(2)));
        await using var behind = await StartAsync(time: new StoppedTime(now.AddMinutes(1)));
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await using var anna = await OpenTabAsync("anna", ahead);
        await using var ben = await OpenTabAsync("ben", behind);

        var first = await anna.WriteAsync(chat, "First");
        var second = await ben.WriteAsync(chat, "Second");

        Assert.Equal((string?)first["createdAt"], (string?)second["createdAt"]);
        Assert.Equal((string?)first["createdAt"], (await CallAsync("anna", HttpMethod.Get, $"/v1/conversations/{chat}")).Text("updatedAt"));
        Assert.Equal([1, 2, 3], (await HistoryAsync("anna", chat)).Select(message => (int)message["seq"]!));
    }

    [Fact]
    public async Task Failed_broadcast_is_a_success_for_the_sender_and_the_message_is_in_the_history()
    {
        await using var api = await StartAsync(configure: services =>
            services.AddSingleton<HubLifetimeManager<ChatHub>, BrokenBroadcast>());
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await using var anna = await OpenTabAsync("anna", api);
        await using var ben = await OpenTabAsync("ben", api);

        var message = await anna.WriteAsync(chat, Secret);

        AssertSame(message, Assert.Single(await HistoryAsync("ben", chat, "afterSeq=1")));
        Assert.Empty(ben.Received);
        var warning = Assert.Single(api.Logs.GetSnapshot(), record => record.Level == LogLevel.Warning && record.Category?.EndsWith("HubMessageEvents", StringComparison.Ordinal) == true);
        Assert.Contains((string)message["id"]!, warning.Message, StringComparison.Ordinal);
        AssertNoSecret(api);
    }

    [Fact]
    public async Task Catching_up_while_both_people_send_has_no_gap_and_no_duplicate()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await using var api = await StartAsync(NoLimit);
        var tabs = await Task.WhenAll(Enumerable.Range(0, 4).Select(number => OpenTabAsync(number % 2 == 0 ? "anna" : "ben", api)));
        var writing = Task.WhenAll(tabs.Select(async tab =>
        {
            for (var number = 0; number < 40; number++)
            {
                await tab.WriteAsync(chat, $"Message {number}");
            }
        }));

        var seqs = new List<int>();
        var partialReads = 0;
        await Eventually.IsTrueAsync(async () =>
        {
            seqs.AddRange((await HistoryAsync("anna", chat, $"afterSeq={seqs.LastOrDefault()}")).Select(message => (int)message["seq"]!));
            partialReads += writing.IsCompleted ? 0 : 1;
            return seqs.Count >= 161;
        });
        await writing;

        Assert.Equal(Enumerable.Range(1, 161), seqs);
        Assert.True(partialReads > 0);
        await DisposeAsync(tabs);
    }

    [Fact]
    public async Task Token_that_expires_while_I_write_loses_and_doubles_nothing()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await using var api = await StartAsync(NoLimit);
        var ids = new List<string>();
        await using (var expiring = await OpenTabAsync("anna", api, life: TimeSpan.FromSeconds(5)))
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(Cancellation);
            timeout.CancelAfter(TimeSpan.FromSeconds(30));
            try
            {
                while (true)
                {
                    timeout.Token.ThrowIfCancellationRequested();
                    ids.Add(ChatTab.NewId());
                    await expiring.WriteAsync(chat, $"Message {ids.Count}", ids[^1]);
                }
            }
            catch (Exception error) when (error is not OperationCanceledException || !timeout.IsCancellationRequested)
            {
                await expiring.Closed.WaitAsync(timeout.Token);
            }
        }

        await using var next = await OpenTabAsync("anna", api);
        foreach (var id in ids.TakeLast(2))
        {
            await next.WriteAsync(chat, "Sent again", id);
        }

        Assert.True(ids.Count > 2);
        Assert.Equal(ids, ((string)(await ExecuteAsync("SELECT string_agg(client_message_id::text, ',' ORDER BY seq) FROM messages"))!).Split(','));
        Assert.Equal(1, await CountAsync($"conversations WHERE last_seq = {ids.Count + 1}"));
    }

    [Fact]
    public async Task Call_that_is_too_large_closes_only_its_connection()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await using var anna = await OpenTabAsync("anna");
        await using var ben = await OpenTabAsync("ben");

        await Assert.ThrowsAnyAsync<Exception>(() => anna.SendAsync(chat, string.Concat(Enumerable.Repeat(Secret, 2000)), ChatTab.NewId()));
        await anna.Closed.WaitAsync(TimeSpan.FromSeconds(20), Cancellation);

        Assert.Equal(2, (int)(await ben.WriteAsync(chat, "Still here"))["seq"]!);
        await using var again = await OpenTabAsync("anna");
        await again.WriteAsync(chat, "Back");
        AssertNoSecret(Api);
    }

    [Fact]
    public async Task Unreadable_call_fails_without_text_and_the_connection_stays()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await using var anna = await OpenTabAsync("anna");

        foreach (var arguments in new object?[][] { [], [Secret], [new { conversationId = chat, body = new[] { Secret } }], [new { body = Secret }, Secret] })
        {
            var error = await Assert.ThrowsAsync<HubException>(() => anna.InvokeAsync(arguments));
            Assert.DoesNotContain(Secret, error.ToString(), StringComparison.Ordinal);
        }

        Assert.Equal("VALIDATION_FAILED", (string?)(await anna.InvokeAsync([null]))["error"]!["code"]);
        await anna.WriteAsync(chat, "Still here");
        AssertNoSecret(Api);
    }

    [Fact]
    public async Task Database_error_saves_nothing_shows_no_text_and_the_repeat_works()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await using var anna = await OpenTabAsync("anna");
        var id = ChatTab.NewId();
        await ExecuteAsync($"ALTER TABLE messages ADD CONSTRAINT test_only CHECK (body <> '{Secret}')");
        try
        {
            var error = await Assert.ThrowsAsync<HubException>(() => anna.SendAsync(chat, Secret, id));
            Assert.DoesNotContain(Secret, error.ToString(), StringComparison.Ordinal);
            Assert.Contains(Api.Logs.GetSnapshot(), record => record.Exception is not null && record.Exception.ToString().Contains("test_only", StringComparison.Ordinal));
        }
        finally
        {
            await ExecuteAsync("ALTER TABLE messages DROP CONSTRAINT test_only");
        }

        Assert.Equal((2, Secret), SeqAndBody(await anna.WriteAsync(chat, Secret, id)));
        await WaitAsync(() => anna.Received.Count == 1);
        AssertNoSecret(Api);
    }

    private static void AssertLimited(JsonNode reply, DateTimeOffset nextAttemptAt)
    {
        Assert.Null(reply["message"]);
        Assert.Equal(("RATE_LIMITED", nextAttemptAt), ((string?)reply["error"]!["code"], (DateTimeOffset)reply["error"]!["nextAttemptAt"]!));
    }

    private static void AssertNoSecret(SocialChatApi api) => Assert.DoesNotContain(
        api.Logs.GetSnapshot(),
        record => $"{record.Message} {record.Exception} {string.Join(' ', record.StructuredState ?? [])}".Contains(Secret, StringComparison.Ordinal));

    private static void AssertSame(JsonNode expected, JsonNode actual) =>
        Assert.True(JsonNode.DeepEquals(expected, actual), $"{expected.ToJsonString()}\n{actual.ToJsonString()}");

    private static (int Seq, string? Body) SeqAndBody(JsonNode message) => ((int)message["seq"]!, (string?)message["body"]);

    private static Task WaitAsync(Func<bool> condition) => Eventually.IsTrueAsync(() => Task.FromResult(condition()));

    private static async Task DisposeAsync(IEnumerable<ChatTab> tabs)
    {
        foreach (var tab in tabs)
        {
            await tab.DisposeAsync();
        }
    }

    private async Task<IReadOnlyList<JsonNode>> HistoryAsync(string userId, string chat, string query = "") =>
        [.. (await CallAsync(userId, HttpMethod.Get, $"/v1/conversations/{chat}/messages?{query}")).Body!["items"]!.AsArray().Select(item => item!)];

    private async Task<string> OpenChatAsync(string from, string to) =>
        (await AcceptAsync(to, await RequestAsync(from, to))).Text("conversationId")!;

    private Task<ChatTab> OpenTabAsync(string userId, SocialChatApi? api = null, TimeSpan? life = null, string sessionId = "first-session") =>
        ChatTab.OpenAsync(api ?? Api, CoreApi.Key.Sign(new() { UserId = userId, SessionId = sessionId, Life = life ?? TimeSpan.FromMinutes(5) }));

    private async Task<SocialChatApi> StartAsync(
        Dictionary<string, string>? settings = null,
        TimeProvider? time = null,
        Action<IServiceCollection>? configure = null)
    {
        var api = new SocialChatApi(CoreApi, Server, settings, time, configure);
        await Eventually.IsTrueAsync(async () =>
        {
            using var client = api.CreateClient();
            using var response = await client.GetAsync("/health/ready", Cancellation);
            return response.StatusCode == HttpStatusCode.OK;
        });
        return api;
    }

    private async Task<HeldLock> LockAsync(string chat)
    {
        var connection = new NpgsqlConnection(Server.ServiceConnectionString);
        await connection.OpenAsync(Cancellation);
        var hold = new HeldLock(connection, await connection.BeginTransactionAsync(Cancellation));
        await hold.ExecuteAsync($"SELECT FROM conversations WHERE id = '{chat}' FOR UPDATE");
        return hold;
    }

    private Task WaitForLockAsync() => Eventually.IsTrueAsync(async () =>
        await CountAsync("pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE '%FOR UPDATE%'") == 1);

    private sealed class HeldLock(NpgsqlConnection connection, NpgsqlTransaction transaction) : IAsyncDisposable
    {
        public async Task ExecuteAsync(string sql)
        {
            await using var command = new NpgsqlCommand(sql, connection, transaction);
            await command.ExecuteNonQueryAsync(Cancellation);
        }

        public Task CommitAsync() => transaction.CommitAsync(Cancellation);

        public async ValueTask DisposeAsync()
        {
            await transaction.DisposeAsync();
            await connection.DisposeAsync();
        }
    }

    private sealed class BrokenBroadcast(ILogger<DefaultHubLifetimeManager<ChatHub>> logger) : DefaultHubLifetimeManager<ChatHub>(logger)
    {
        public override Task SendUsersAsync(IReadOnlyList<string> userIds, string methodName, object?[] args, CancellationToken cancellationToken = default) =>
            Task.FromException(new InvalidOperationException($"Cannot send {args[0]}"));
    }
}
