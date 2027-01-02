using System.Text.Json.Nodes;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>How many people have read a message of mine in a group.</summary>
public sealed class GroupReadCountTests(PostgresServer server, CoreApi coreApi)
    : GroupTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    private protected override Dictionary<string, string>? Settings => new(base.Settings!) { ["Limits:GroupInvitesPerDay"] = "1000" };

    [Fact]
    public async Task Only_present_members_who_joined_before_the_message_and_read_it_count()
    {
        await SaveFriendsAsync("anna", "ben", "carl", "late", "former");
        var group = await CreateWithAsync("anna", "ben", "carl", "former");
        await using var anna = await OpenTabAsync("anna");
        var first = (long)(await anna.WriteAsync(group, "First"))["seq"]!;
        await InviteAsync("anna", group, "late");
        await JoinAsync("late", group);
        var second = (long)(await anna.WriteAsync(group, "Second"))["seq"]!;
        Assert.Equal($"{first}:0 {second}:0", await CountsAsync("anna", group));

        await anna.ReadAsync(group, second);
        Assert.Equal($"{first}:0 {second}:0", await CountsAsync("anna", group));
        await MarkAsync("ben", group, first - 1);
        Assert.Equal($"{first}:0 {second}:0", await CountsAsync("anna", group));
        await MarkAsync("ben", group, first);
        Assert.Equal($"{first}:1 {second}:0", await CountsAsync("anna", group));
        await MarkAsync("late", group, second);
        Assert.Equal($"{first}:1 {second}:1", await CountsAsync("anna", group));
        await MarkAsync("former", group, second);
        Assert.Equal($"{first}:2 {second}:2", await CountsAsync("anna", group));
        await LeaveAsync("former", group);
        Assert.Equal($"{first}:1 {second}:1", await CountsAsync("anna", group));

        await InviteAsync("anna", group, "former");
        await JoinAsync("former", group);
        await MarkAsync("former", group, 1000);
        Assert.Equal($"{first}:1 {second}:1", await CountsAsync("anna", group));
        Assert.Equal("", await CountsAsync("ben", group));
    }

    [Fact]
    public async Task Each_author_is_told_the_new_numbers_of_their_own_texts_and_nobody_learns_who_reads()
    {
        await SaveFriendsAsync("anna", "ben", "carl", "dora");
        var group = await CreateWithAsync("anna", "ben", "carl", "dora");
        await using var anna1 = await OpenTabAsync("anna");
        await using var anna2 = await OpenTabAsync("anna");
        await using var ben = await OpenTabAsync("ben");
        await using var carl = await OpenTabAsync("carl");
        await using var dora = await OpenTabAsync("dora");
        await anna1.WriteAsync(group, "Five");
        await ben.WriteAsync(group, "Six");
        await anna1.WriteAsync(group, "Seven");
        await carl.WriteAsync(group, "Eight");
        await RenameAsync("anna", group, "Book club");

        await carl.ReadAsync(group, 1000);
        await dora.ReadAsync(group, 6);
        await dora.ReadAsync(group, 6);
        await dora.ReadAsync(group, 3);
        await dora.ReadAsync(group, 7);
        await WaitAsync(() => anna1.ReadCounts.Count == 3 && anna2.ReadCounts.Count == 3 && ben.ReadCounts.Count == 2);

        Assert.Equal(["5:1 7:1", "5:2", "7:2"], anna1.ReadCounts.Select(Update));
        Assert.Equal(["5:1 7:1", "5:2", "7:2"], anna2.ReadCounts.Select(Update));
        Assert.Equal(["6:1", "6:2"], ben.ReadCounts.Select(Update));
        Assert.Equal($$"""{"conversationId":"{{group}}","readCounts":[{"seq":6,"count":1}]}""", ben.ReadCounts.First().ToJsonString());
        Assert.Equal(("5:2 7:2", "6:2"), (await CountsAsync("anna", group), await CountsAsync("ben", group)));
        // The answer comes after every event that the first mark of Carl sent to him.
        await carl.ReadAsync(group, 1);
        Assert.True(carl.ReadCounts.IsEmpty && dora.ReadCounts.IsEmpty);
        Assert.True(anna1.Reads.IsEmpty && ben.Reads.IsEmpty);
        Assert.Single(carl.Reads);

        static string Update(JsonNode update) => DescribeCounts(update["readCounts"]);
    }

    [Fact]
    public async Task Author_who_left_or_came_back_is_not_told_about_texts_they_cannot_see()
    {
        await SaveFriendsAsync("anna", "ben", "carl");
        var group = await CreateWithAsync("anna", "ben", "carl");
        await using var ben = await OpenTabAsync("ben");
        await using var carl = await OpenTabAsync("carl");
        await ben.WriteAsync(group, "Before");
        await LeaveAsync("ben", group);
        await carl.ReadAsync(group, 1000);
        await InviteAsync("anna", group, "ben");
        await JoinAsync("ben", group);
        await MarkAsync("anna", group, 1000);
        var after = (long)(await ben.WriteAsync(group, "After"))["seq"]!;
        await carl.ReadAsync(group, 1000);
        await WaitAsync(() => !ben.ReadCounts.IsEmpty);

        Assert.Equal($"{after}:1", DescribeCounts(Assert.Single(ben.ReadCounts)["readCounts"]));
        Assert.Equal($"{after}:1", await CountsAsync("ben", group));
    }

    [Fact]
    public async Task Person_who_joins_right_after_a_text_and_reads_does_not_count_and_tells_nobody()
    {
        await SaveFriendsAsync("anna", "ben", "late");
        var group = await CreateWithAsync("anna", "ben");
        await InviteAsync("anna", group, "late");
        await using var anna = await OpenTabAsync("anna");
        var seq = (long)(await anna.WriteAsync(group, "Before"))["seq"]!;
        await JoinAsync("late", group);
        Assert.Equal(seq, await ExecuteAsync($"SELECT joined_seq FROM conversation_members WHERE conversation_id = '{group}' AND user_id = 'late'"));

        await MarkAsync("late", group, 1000);
        await MarkAsync("ben", group, 1000);
        await WaitAsync(() => anna.ReadCounts.Any(update => DescribeCounts(update["readCounts"]) != $"{seq}:0"));

        Assert.Equal($"{seq}:1", DescribeCounts(Assert.Single(anna.ReadCounts)["readCounts"]));
        Assert.Equal($"{seq}:1", await CountsAsync("anna", group));
    }

    [Fact]
    public async Task One_event_has_at_most_the_50_newest_texts_and_the_history_has_the_rest()
    {
        await SaveFriendsAsync("anna", "ben");
        var group = await CreateWithAsync("anna", "ben");
        await AddMessagesAsync(group, "anna", 51);
        await using var anna = await OpenTabAsync("anna");

        await MarkAsync("ben", group, 1000);
        await WaitAsync(() => !anna.ReadCounts.IsEmpty);

        var told = Assert.Single(anna.ReadCounts)["readCounts"]!.AsArray();
        Assert.Equal(Enumerable.Range(4, 50), told.Select(entry => (int)entry!["seq"]!));
        Assert.Equal("3:1", (await CountsAsync("anna", group, "beforeSeq=4")));
    }

    [Fact]
    public async Task Parallel_readers_on_two_instances_end_at_the_right_number_with_one_event_each()
    {
        string[] people = [.. Enumerable.Range(1, 49).Select(number => $"person-{number}")];
        await SaveFriendsAsync("anna", people);
        // One call invites at most 30 people.
        var group = await CreateWithAsync("anna", people[..30]);
        await InviteAsync("anna", group, people[30..]);
        foreach (var person in people[30..])
        {
            await JoinAsync(person, group);
        }

        await using var second = await StartAsync(Settings);
        await using var anna1 = await OpenTabAsync("anna");
        await using var anna2 = await OpenTabAsync("anna", second);
        var readers = new List<ChatTab>();
        foreach (var (person, index) in people.Select((person, index) => (person, index)))
        {
            readers.Add(await OpenTabAsync(person, index % 2 == 0 ? Api : second));
        }

        var seq = (long)(await anna1.WriteAsync(group, "Hello"))["seq"]!;
        await Task.WhenAll(readers.Select(reader => reader.ReadAsync(group, seq)));
        await WaitAsync(() => anna1.ReadCounts.Count + anna2.ReadCounts.Count >= 49);

        // Without Redis (CH-B11) each tab gets the events of its own instance.
        Assert.Equal(49, anna1.ReadCounts.Concat(anna2.ReadCounts).Max(Count));
        Assert.Equal(49, anna1.ReadCounts.Count + anna2.ReadCounts.Count);
        Assert.Equal($"{seq}:49", await CountsAsync("anna", group));
        Assert.All(readers, reader => Assert.Empty(reader.ReadCounts));
        Assert.Equal(49, readers.Sum(reader => reader.Reads.Count));
        await DisposeAsync(readers);

        static int Count(JsonNode update) => (int)Assert.Single(update["readCounts"]!.AsArray())!["count"]!;
    }

    [Fact]
    public async Task Direct_chat_keeps_the_mark_of_the_partner_and_has_no_counts()
    {
        await SavePeopleAsync("anna", "ben");
        var chat = await OpenChatAsync("anna", "ben");
        await using var anna = await OpenTabAsync("anna");
        await anna.WriteAsync(chat, "Hello");

        await MarkAsync("ben", chat, 1000);
        await WaitAsync(() => !anna.Reads.IsEmpty);

        Assert.Empty(anna.ReadCounts);
        Assert.Equal("", await CountsAsync("anna", chat));
    }

    private static string DescribeCounts(JsonNode? counts) => string.Join(' ', counts!.AsArray().Select(entry => $"{entry!["seq"]}:{entry["count"]}"));

    private async Task<string> CountsAsync(string userId, string group, string query = "") => DescribeCounts((await HistoryAsync(userId, group, query))["readCounts"]);

    private async Task MarkAsync(string userId, string group, long seq)
    {
        await using var tab = await OpenTabAsync(userId);
        await tab.ReadAsync(group, seq);
    }
}
