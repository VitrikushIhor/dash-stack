using System.Collections.Concurrent;
using System.Net;
using System.Text.Json.Nodes;
using DashStack.SocialChat.Api.Hubs;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class ReadStateTests(PostgresServer server, CoreApi coreApi)
    : ChatTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    private const string NotFound = """{"lastReadSeq":null,"error":{"code":"NOT_FOUND","errors":[],"nextAttemptAt":null}}""";

    [Fact]
    public async Task New_chat_starts_as_read_for_both_and_the_next_message_is_unread_only_for_the_other()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        Assert.Equal((0, 1, 1), await StateAsync("anna", chat));
        Assert.Equal((0, 1, 1), await StateAsync("ben", chat));
        Assert.Equal((0, 0), (await TotalAsync("anna"), await TotalAsync("ben")));
        await using var anna = await OpenTabAsync("anna");

        await anna.WriteAsync(chat, "Hi");

        Assert.Equal((0, 1, 1), await StateAsync("anna", chat));
        Assert.Equal((1, 1, 1), await StateAsync("ben", chat));
        Assert.Equal((0, 1), (await TotalAsync("anna"), await TotalAsync("ben")));
    }

    [Fact]
    public async Task Mark_moves_only_forward_and_not_past_the_last_message()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await AddMessagesAsync(chat, "ben", 9);
        await using var anna = await OpenTabAsync("anna");

        foreach (var (seq, mark) in new (long, int)[] { (0, 1), (1, 1), (4, 4), (4, 4), (3, 4), (0, 4), (5, 5), (10, 10), (11, 10), (long.MaxValue, 10) })
        {
            Assert.Equal(mark, await anna.ReadAsync(chat, seq));
            Assert.Equal((10 - mark, mark, 1), await StateAsync("anna", chat));
        }

        await AddMessagesAsync(chat, "ben", 1);
        Assert.Equal((1, 10, 1), await StateAsync("anna", chat));
        Assert.Equal((0, 1, 10), await StateAsync("ben", chat));
    }

    [Fact]
    public async Task Mark_that_was_far_ahead_does_not_hide_later_messages()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await using var anna = await OpenTabAsync("anna");

        await AddMessagesAsync(chat, "ben", 1);

        Assert.Equal(2, await anna.ReadAsync(chat, 1000));
        await AddMessagesAsync(chat, "ben", 3);

        Assert.Equal((3, 2, 1), await StateAsync("anna", chat));
    }

    [Fact]
    public async Task Only_messages_that_other_people_wrote_are_unread()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await using var anna = await OpenTabAsync("anna");
        await AddMessagesAsync(chat, "ben", 2);
        await anna.WriteAsync(chat, "Between");
        await AddMessagesAsync(chat, "ben", 1);
        await anna.WriteAsync(chat, "Last");

        Assert.Equal((3, 1, 1), await StateAsync("anna", chat));
        Assert.Equal((2, 1, 1), await StateAsync("ben", chat));

        await anna.ReadAsync(chat, 3);
        Assert.Equal((1, 3, 1), await StateAsync("anna", chat));
        await ExecuteAsync("UPDATE messages SET body = NULL WHERE sender_id = 'ben'");
        Assert.Equal((1, 3, 1), await StateAsync("anna", chat));
        await ExecuteAsync("UPDATE messages SET kind = 'SYSTEM', client_message_id = NULL WHERE seq = 5");
        Assert.Equal((0, 3, 1), await StateAsync("anna", chat));
        Assert.Equal(0, await TotalAsync("anna"));
    }

    [Fact]
    public async Task Member_of_a_group_has_no_unread_messages_from_before_joining()
    {
        await SavePeopleAsync("anna", "ben", "carl");
        var group = await StoreGroupAsync("Film club", ("anna", 0), ("ben", 3), ("carl", 5));
        await AddMessagesAsync(group, "anna", 5);
        await using var ben = await OpenTabAsync("ben");

        Assert.Equal((2, 3, null), await StateAsync("ben", group));
        Assert.Equal((0, 5, null), await StateAsync("carl", group));
        Assert.Equal((0, 0, null), await StateAsync("anna", group));
        Assert.Equal((2, 0), (await TotalAsync("ben"), await TotalAsync("carl")));

        Assert.Equal(3, await ben.ReadAsync(group, 2));
        Assert.Equal(1, await CountAsync("conversation_members WHERE user_id = 'ben' AND last_read_seq = 0"));
        Assert.Equal(4, await ben.ReadAsync(group, 4));
        await WaitAsync(() => !ben.Reads.IsEmpty);
        Assert.Equal(4, (int)Assert.Single(ben.Reads)["seq"]!);
        Assert.Equal((1, 4, null), await StateAsync("ben", group));
    }

    [Theory]
    [InlineData(99, 99)]
    [InlineData(100, 100)]
    [InlineData(101, 100)]
    public async Task Count_of_a_chat_stops_at_100_and_the_total_adds_these_counts(int messages, int expected)
    {
        await SavePeopleAsync("anna", "ben", "carl");
        var chat = await OpenChatAsync("anna", "ben");
        var other = await OpenChatAsync("anna", "carl");
        await AddMessagesAsync(chat, "anna", 120);
        await AddMessagesAsync(chat, "ben", messages);
        await AddMessagesAsync(other, "carl", 7);
        await using var anna = await OpenTabAsync("anna");

        Assert.Equal((expected, 1, 1), await StateAsync("anna", chat));
        Assert.Equal(expected + 7, await TotalAsync("anna"));

        await anna.ReadAsync(chat, 121 + messages - 2);
        Assert.Equal(2 + 7, await TotalAsync("anna"));
    }

    [Fact]
    public async Task Total_is_the_sum_of_all_pages_of_the_list_with_a_constant_number_of_queries()
    {
        await SaveAsync("anna");
        Api.Logs.Clear();
        Assert.Equal(0, await TotalAsync("anna"));
        Assert.Equal(2, CountQueries());
        foreach (var number in Enumerable.Range(1, 25))
        {
            var chat = await StoreGroupAsync($"Group {number}", ("anna", number % 3), ("ben", 0));
            await AddMessagesAsync(chat, "ben", number * 5);
            await AddMessagesAsync(chat, "anna", number % 4);
            await ExecuteAsync($"UPDATE conversation_members SET last_read_seq = {number % 7} WHERE conversation_id = '{chat}' AND user_id = 'anna'");
        }

        // The first cursor of an instance also reads the encryption keys.
        await CallAsync("anna", HttpMethod.Get, "/v1/conversations");
        var expected = Enumerable.Range(1, 25).Sum(number => Math.Min(100, (number * 5) - Math.Min(number * 5, Math.Max(number % 3, number % 7))));
        var counts = new List<int>();
        string? cursor = null;
        do
        {
            Api.Logs.Clear();
            var page = await CallAsync("anna", HttpMethod.Get, $"/v1/conversations?cursor={cursor}");
            Assert.InRange(CountQueries(), 1, 2);
            counts.AddRange(page.Body!["items"]!.AsArray().Select(item => (int)item!["unreadCount"]!));
            cursor = page.Text("nextCursor");
        }
        while (cursor is not null);

        Api.Logs.Clear();
        Assert.Equal(expected, await TotalAsync("anna"));
        Assert.Equal(2, CountQueries());
        Assert.Equal((25, expected), (counts.Count, counts.Sum()));
    }

    [Fact]
    public async Task Parallel_marks_from_two_instances_end_at_the_greatest_and_each_step_has_one_event()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await AddMessagesAsync(chat, "ben", 400);
        await using var second = await StartAsync();
        await using var ben1 = await OpenTabAsync("ben");
        await using var ben2 = await OpenTabAsync("ben", second);
        var tabs = await Task.WhenAll(Enumerable.Range(0, 10).Select(number => OpenTabAsync("anna", number % 2 == 0 ? Api : second)));
        var random = new Random(9);
        var marks = new ConcurrentBag<long>();

        for (var round = 1; round <= 10; round++)
        {
            var seqs = Enumerable.Range((round * 40) - 30, 40).ToArray();
            random.Shuffle(seqs);
            await Task.WhenAll(tabs.Select(async (tab, number) =>
            {
                foreach (var seq in seqs.Where((_, index) => index % tabs.Length == number))
                {
                    var mark = await tab.ReadAsync(chat, seq);
                    Assert.True(mark >= Math.Min(seq, 401), $"{mark} after {seq}");
                    marks.Add(mark);
                }
            }));
            Assert.Equal(Math.Min(seqs.Max(), 401), (await StateAsync("anna", chat)).Mine);
        }

        // There is no Redis yet, so an event goes only to the tabs of the instance that saved the mark.
        await WaitAsync(() => ben1.Reads.Concat(ben2.Reads).Any(read => (int)read["seq"]! == 401));
        await WaitAsync(() => ben1.Reads.Count + ben2.Reads.Count == marks.Where(mark => mark > 1).Distinct().Count());
        var told = ben1.Reads.Concat(ben2.Reads).Select(read => (long)read["seq"]!).ToList();
        Assert.Equal(told.Distinct().Order(), told.Order());
        Assert.Equal((0, 401, 1), await StateAsync("anna", chat));
        await DisposeAsync(tabs);
    }

    [Theory]
    [InlineData(3, 5)]
    [InlineData(6, 6, 6)]
    public async Task Mark_that_waited_for_another_one_compares_again(int seq, int expected, params int[] told)
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await AddMessagesAsync(chat, "ben", 9);
        await using var anna = await OpenTabAsync("anna");
        await using var ben = await OpenTabAsync("ben");
        await using var hold = await LockAsync(chat);
        await hold.ExecuteAsync("UPDATE conversation_members SET last_read_seq = 5 WHERE user_id = 'anna'");

        var marking = anna.ReadAsync(chat, seq);
        await WaitForLockAsync("UPDATE conversation_members");
        await hold.CommitAsync();

        Assert.Equal(expected, await marking);
        Assert.Equal((10 - expected, expected, 1), await StateAsync("anna", chat));
        await anna.ReadAsync(chat, 10);
        await WaitAsync(() => ben.Reads.Any(read => (int)read["seq"]! == 10));
        Assert.Equal([.. told, 10], ben.Reads.Select(read => (int)read["seq"]!));
    }

    [Fact]
    public async Task Reading_does_not_wait_for_a_sender_and_a_sender_does_not_wait_for_reading()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await AddMessagesAsync(chat, "ben", 4);
        await using var anna = await OpenTabAsync("anna");
        await using (await LockAsync(chat))
        {
            Assert.Equal(5, await anna.ReadAsync(chat, 5).WaitAsync(TimeSpan.FromSeconds(20), Cancellation));
        }

        await using var reading = await LockAsync(UnknownId);
        await reading.ExecuteAsync("UPDATE conversation_members SET last_read_seq = 5");
        Assert.Equal(6, (int)(await anna.WriteAsync(chat, "Hi").WaitAsync(TimeSpan.FromSeconds(20), Cancellation))["seq"]!);
    }

    [Fact]
    public async Task Marking_while_messages_arrive_ends_with_nothing_unread()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await using var api = await StartAsync(NoLimit);
        await using var anna = await OpenTabAsync("anna", api);
        await using var annaElsewhere = await OpenTabAsync("anna", api);
        var senders = await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => OpenTabAsync("ben", api)));
        var marking = new ConcurrentQueue<Task>();
        foreach (var tab in new[] { anna, annaElsewhere })
        {
            tab.Connection.On<JsonNode>("MessageCreated", message => marking.Enqueue(tab.ReadAsync(chat, (long)message["seq"]!)));
        }

        await Task.WhenAll(senders.Select(async tab =>
        {
            for (var number = 0; number < 30; number++)
            {
                await tab.WriteAsync(chat, $"Message {number}");
            }
        }));
        await WaitAsync(() => marking.Count == 180);
        await Task.WhenAll(marking);

        Assert.Equal((0, 91, 1), await StateAsync("anna", chat));
        Assert.Equal(0, await TotalAsync("anna"));
        await DisposeAsync(senders);
    }

    [Fact]
    public async Task Every_tab_of_me_and_my_partner_is_told_only_when_the_mark_moves_and_a_stranger_never()
    {
        await SavePeopleAsync("anna", "ben", "carl");
        var chat = await OpenChatAsync("anna", "ben");
        var other = await OpenChatAsync("ben", "carl");
        await AddMessagesAsync(chat, "ben", 3);
        await AddMessagesAsync(other, "ben", 1);
        await using var anna1 = await OpenTabAsync("anna");
        await using var anna2 = await OpenTabAsync("anna");
        await using var ben1 = await OpenTabAsync("ben");
        await using var ben2 = await OpenTabAsync("ben");
        await using var carl = await OpenTabAsync("carl");

        await anna1.ReadAsync(chat, 3);
        await anna2.ReadAsync(chat, 3);
        await anna2.ReadAsync(chat, 2);
        await anna2.ReadAsync(chat, 50);
        await carl.ReadAsync(other, 2);

        await WaitAsync(() => ben1.Reads.Count >= 3 && ben2.Reads.Count >= 3 && anna1.Reads.Count >= 2 && anna2.Reads.Count >= 2 && !carl.Reads.IsEmpty);
        string[] expected = [Read(chat, "anna", 3), Read(chat, "anna", 4)];
        Assert.All([anna1, anna2], tab => Assert.Equal(expected, tab.Reads.Select(read => read.ToJsonString())));
        Assert.All([ben1, ben2], tab => Assert.Equal([.. expected, Read(other, "carl", 2)], tab.Reads.Select(read => read.ToJsonString())));
        Assert.Equal([Read(other, "carl", 2)], carl.Reads.Select(read => read.ToJsonString()));

        static string Read(string chat, string userId, int seq) =>
            new JsonObject { ["conversationId"] = chat, ["userId"] = userId, ["seq"] = seq }.ToJsonString();
    }

    [Fact]
    public async Task Other_members_of_a_group_are_not_told_what_I_read()
    {
        await SavePeopleAsync("anna", "ben");
        var group = await StoreGroupAsync("Film club", ("anna", 0), ("ben", 0));
        var direct = await OpenChatAsync("anna", "ben");
        await AddMessagesAsync(group, "ben", 2);
        await AddMessagesAsync(direct, "ben", 1);
        await using var anna = await OpenTabAsync("anna");
        await using var ben = await OpenTabAsync("ben");

        await anna.ReadAsync(group, 2);
        await anna.ReadAsync(direct, 2);

        await WaitAsync(() => anna.Reads.Count == 2 && !ben.Reads.IsEmpty);
        Assert.Equal(direct, (string?)Assert.Single(ben.Reads)["conversationId"]);
        Assert.Equal((0, 0, null), await StateAsync("ben", group));
    }

    [Fact]
    public async Task Stranger_cannot_tell_a_chat_from_an_unknown_one()
    {
        await SavePeopleAsync("anna", "ben", "carl");
        var chat = await OpenChatAsync("anna", "ben");
        await AddMessagesAsync(chat, "ben", 2);
        await using var carl = await OpenTabAsync("carl");
        await using var anna = await OpenTabAsync("anna");
        var answers = new List<(string Reply, int Queries)>();

        foreach (var id in new[] { chat, UnknownId, "not-an-id", "", null })
        {
            Api.Logs.Clear();
            var reply = await carl.MarkAsync(id, 3);
            answers.Add((reply.ToJsonString(), CountQueries()));
        }

        Assert.All(answers, answer => Assert.Equal((NotFound, 2), answer));
        Assert.Equal(2, await CountAsync("conversation_members WHERE last_read_seq = 1"));
        await ExecuteAsync("DELETE FROM conversation_members WHERE user_id = 'anna'");
        Assert.Equal(NotFound, (await anna.MarkAsync(chat, 3)).ToJsonString());
        Assert.Equal(0, await TotalAsync("anna"));
    }

    [Fact]
    public async Task Wrong_place_is_an_error_and_the_connection_stays()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await AddMessagesAsync(chat, "ben", 1);
        await using var anna = await OpenTabAsync("anna");
        Api.Logs.Clear();

        foreach (var (seq, reason) in new (long?, string)[] { (null, "REQUIRED"), (-1, "NOT_SUPPORTED"), (long.MinValue, "NOT_SUPPORTED") })
        {
            var reply = await anna.MarkAsync(chat, seq);
            Assert.Null(reply["lastReadSeq"]);
            Assert.Equal("VALIDATION_FAILED", (string?)reply["error"]!["code"]);
            Assert.Equal($"seq:{reason}", string.Join(',', reply["error"]!["errors"]!.AsArray().Select(error => $"{error!["field"]}:{error["reason"]}")));
        }

        Assert.Equal("VALIDATION_FAILED", (string?)(await anna.Connection.InvokeAsync<JsonNode>("MarkRead", null, Cancellation))["error"]!["code"]);
        Assert.Equal(0, CountQueries());
        foreach (var seq in new object[] { 1.5, "x", true })
        {
            await Assert.ThrowsAsync<HubException>(() => anna.MarkAsync(chat, seq));
        }

        Assert.Equal(2, await anna.ReadAsync(chat, 2));
    }

    [Fact]
    public async Task Lost_event_is_a_success_and_both_people_see_the_mark_after_they_connect_again()
    {
        await using var api = await StartAsync(configure: services =>
            services.AddSingleton<HubLifetimeManager<ChatHub>, BrokenBroadcast>());
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await AddMessagesAsync(chat, "ben", 2);
        await using (var anna = await OpenTabAsync("anna", api))
        await using (var ben = await OpenTabAsync("ben", api))
        {
            Assert.Equal(3, await anna.ReadAsync(chat, 3));
            Assert.Empty(ben.Reads);
        }

        await using var again = await OpenTabAsync("ben");
        Assert.Equal((0, 1, 3), await StateAsync("ben", chat));
        Assert.Equal((0, 3, 1), await StateAsync("anna", chat));
        Assert.Equal(0, await TotalAsync("anna"));
        var warning = Assert.Single(api.Logs.GetSnapshot(), record => record.Level == LogLevel.Warning && record.Category?.EndsWith("HubMessageEvents", StringComparison.Ordinal) == true);
        Assert.Contains(chat, warning.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Mark_is_saved_when_the_tab_closes_before_the_answer()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await AddMessagesAsync(chat, "ben", 2);
        var anna = await OpenTabAsync("anna");
        await using var hold = await LockAsync(chat);
        await hold.ExecuteAsync("UPDATE conversation_members SET last_read_seq = 2 WHERE user_id = 'anna'");

        var marking = anna.MarkAsync(chat, 3);
        await WaitForLockAsync("UPDATE conversation_members");
        await anna.DisposeAsync();
        await Assert.ThrowsAnyAsync<Exception>(() => marking);
        await WaitAsync(() => Api.Logs.GetSnapshot().Any(record => record.Message.StartsWith("Removing connection", StringComparison.Ordinal)));
        await hold.CommitAsync();

        await Eventually.IsTrueAsync(async () => await StateAsync("anna", chat) == (0, 3, 1));
    }

    [Fact]
    public async Task Chat_with_a_deleted_account_can_still_be_read()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await AddMessagesAsync(chat, "ben", 2);
        await ExecuteAsync("DELETE FROM profiles WHERE user_id = 'ben'");
        await using var anna = await OpenTabAsync("anna");

        Assert.Equal(3, await anna.ReadAsync(chat, 3));
        Assert.Equal((0, 3, 1), await StateAsync("anna", chat));
        await ExecuteAsync("DELETE FROM conversation_members WHERE user_id = 'ben'");
        Assert.Equal((0, 3, null), await StateAsync("anna", chat));
    }

    private async Task<(int Unread, int Mine, int? Partners)> StateAsync(string userId, string chat)
    {
        var answer = await CallAsync(userId, HttpMethod.Get, $"/v1/conversations/{chat}");
        Assert.True(answer.Status == HttpStatusCode.OK, answer.ToString());
        return ((int)answer.Body!["unreadCount"]!, (int)answer.Body["lastReadSeq"]!, (int?)answer.Body["partnerLastReadSeq"]);
    }

    private async Task<int> TotalAsync(string userId) =>
        (int)(await CallAsync(userId, HttpMethod.Get, "/v1/me/counters")).Body!["unreadMessages"]!;

    private sealed class BrokenBroadcast(ILogger<DefaultHubLifetimeManager<ChatHub>> logger) : DefaultHubLifetimeManager<ChatHub>(logger)
    {
        public override Task SendUsersAsync(IReadOnlyList<string> userIds, string methodName, object?[] args, CancellationToken cancellationToken = default) =>
            Task.FromException(new InvalidOperationException("Cannot send"));
    }
}
