using System.Globalization;
using System.Net;
using System.Text.RegularExpressions;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>Plans of the chat queries with many rows. The automatic indexes of foreign keys are off, so a missing one shows here.</summary>
public sealed class ConversationPlanTests(PostgresServer server, CoreApi coreApi, ITestOutputHelper output)
    : RequestTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    private const string LongChat = "0198b0a0-0000-7000-8000-000000000000";

    // 50,000 chats. The viewer has 50 of them with one message and one more with 20,000 of the partner. Messages of
    // other chats lie between them, like in real life. With few rows PostgreSQL reads a whole table on purpose, because that
    // is faster. Each statement has its own time limit.
    private static readonly string[] Seed =
    [
        """
        INSERT INTO conversations (id, kind, user_low_id, user_high_id, last_seq, last_message_at, created_at)
        SELECT gen_random_uuid(), 'DIRECT', CASE WHEN n <= 50 THEN 'a-viewer' ELSE 'b-' || n % 5000 END, 'c-' || n, CASE WHEN n BETWEEN 51 AND 60 THEN 2000 ELSE 1 END, now() - n * interval '1 minute', now() - interval '60 days'
        FROM generate_series(1, 50000) AS n
        """,
        $"""
        INSERT INTO conversations (id, kind, user_low_id, user_high_id, last_seq, last_message_at, created_at)
        VALUES ('{LongChat}', 'DIRECT', 'a-viewer', 'd', 20000, now(), now() - interval '60 days')
        """,
        """
        INSERT INTO conversation_members (conversation_id, user_id, kind, role, joined_seq, last_read_seq)
        SELECT id, unnest(ARRAY[user_low_id, user_high_id]), 'DIRECT', 'MEMBER', 0, 0 FROM conversations
        """,
        """
        INSERT INTO messages (id, conversation_id, seq, kind, sender_id, client_message_id, body, created_at)
        SELECT gen_random_uuid(), id, seq, 'TEXT', CASE WHEN last_seq = 1 THEN user_low_id ELSE user_high_id END, gen_random_uuid(), 'Is it more natural to say "I would like"?', now()
        FROM conversations, generate_series(1, last_seq) AS seq
        WHERE user_low_id = 'a-viewer' OR last_seq > 1
        ORDER BY random()
        """,
        // As if an average chat had about 140 messages. Then PostgreSQL expects fewer unread ones than the limit of the count.
        "ALTER TABLE messages ALTER COLUMN conversation_id SET (n_distinct = 280)",
        "ANALYZE",
    ];

    [Fact]
    public async Task Chat_queries_use_indexes_and_never_read_a_whole_table()
    {
        await ResetAsync();
        foreach (var statement in Seed)
        {
            await ExecuteAsync(statement);
        }

        var list = await ExplainAsync("", "FROM conversation_members");
        var next = await ExplainAsync($"?cursor={(await CallAsync("a-viewer", HttpMethod.Get, "/v1/conversations")).Text("nextCursor")}", "FROM conversation_members");
        var newest = await ExplainAsync($"/{LongChat}/messages", "FROM messages");
        var older = await ExplainAsync($"/{LongChat}/messages?beforeSeq=10000", "FROM messages");
        var missed = await ExplainAsync($"/{LongChat}/messages?afterSeq=10000", "FROM messages");
        var member = await ExplainAsync($"/{LongChat}/messages", "FROM conversation_members");
        var one = await ExplainAsync($"/{LongChat}", "FROM conversation_members");
        var total = await ExplainAsync("/v1/me/counters", "FROM conversation_members");

        Assert.All([list, next, newest, older, missed, member, one, total], plan => Assert.DoesNotContain("Seq Scan", plan, StringComparison.Ordinal));
        Assert.All([list, next, total], plan => Assert.Contains("ix_conversation_members_user_id_conversation_id", plan, StringComparison.Ordinal));
        Assert.All([newest, older, missed], plan =>
        {
            Assert.Contains("ix_messages_conversation_id_seq", plan, StringComparison.Ordinal);
            // The index gives the order, so 51 rows are read and not the whole chat.
            Assert.DoesNotContain("Sort", plan, StringComparison.Ordinal);
        });
        // The long chat is on the first page. Of its 20,000 unread messages only the first 100 are read.
        Assert.All([list, one, total], AssertCountStopsEarly);
    }

    [Fact]
    public async Task One_chat_reads_one_message_also_when_the_statistics_are_older_than_its_growth()
    {
        await ResetAsync();
        // The automatic ANALYZE would hide the problem at a random moment.
        await ExecuteAsync("ALTER TABLE messages SET (autovacuum_enabled = false)");
        await ExecuteAsync(
            $"""
            INSERT INTO conversations (id, kind, user_low_id, user_high_id, last_seq, last_message_at, created_at) VALUES ('{LongChat}', 'DIRECT', 'a-viewer', 'd', 1, now(), now());
            INSERT INTO conversation_members (conversation_id, user_id, kind, role, joined_seq, last_read_seq) VALUES ('{LongChat}', 'a-viewer', 'DIRECT', 'MEMBER', 0, 0);
            INSERT INTO messages (id, conversation_id, seq, kind, sender_id, body, created_at) VALUES (gen_random_uuid(), '{LongChat}', 1, 'TEXT', 'd', 'Hello', now());
            ANALYZE;
            INSERT INTO messages (id, conversation_id, seq, kind, sender_id, body, created_at)
            SELECT gen_random_uuid(), '{LongChat}', seq, 'TEXT', 'd', 'Hello', now() FROM generate_series(2, 20000) AS seq;
            UPDATE conversations SET last_seq = 20000
            """);

        var plan = await ExplainAsync($"/{LongChat}", "FROM conversation_members");

        // Only the lines of the nodes that read messages: other tables have a few rows here, so PostgreSQL filters those.
        Assert.DoesNotMatch(@" on messages [^\n]*(\n(?! *->)[^\n]*)*Rows Removed by", plan);
        Assert.Matches(@"ix_messages_conversation_id_seq on messages \w+ +\(.*actual time=\S+ rows=1 loops=1\)", plan);
        AssertCountStopsEarly(plan);
        AssertCountStopsEarly(await ExplainAsync("/v1/me/counters", "FROM conversation_members"));
    }

    // Statistics, settings and the size of the tables stay after DELETE, and the plans depend on them.
    private Task<object?> ResetAsync() => ExecuteAsync(
        """
        TRUNCATE conversations CASCADE;
        ALTER TABLE messages RESET (autovacuum_enabled);
        ALTER TABLE messages ALTER COLUMN conversation_id RESET (n_distinct);
        ANALYZE
        """);

    private static void AssertCountStopsEarly(string plan)
    {
        var reads = Regex.Matches(plan, @" on messages .*actual time=\S+ rows=(\d+) loops=(\d+)");
        Assert.NotEmpty(reads);
        Assert.InRange(reads.Sum(read => long.Parse(read.Groups[1].Value, CultureInfo.InvariantCulture) * long.Parse(read.Groups[2].Value, CultureInfo.InvariantCulture)), 1, 250);
    }

    private async Task<string> ExplainAsync(string address, string part)
    {
        using var commands = new SentCommands();
        using (commands.Listen(Server.ServiceConnectionString))
        {
            var answer = await CallAsync("a-viewer", HttpMethod.Get, address.StartsWith("/v1", StringComparison.Ordinal) ? address : $"/v1/conversations{address}");
            Assert.True(answer.Status == HttpStatusCode.OK, answer.ToString());
        }

        var command = Assert.Single(commands.All, command => command.CommandText.Contains(part, StringComparison.Ordinal));
        var plan = await SentCommands.ExplainAsync(command, Server.ServiceConnectionString);
        output.WriteLine($"{address}\n{command.CommandText}\n\n{plan}\n");
        return plan;
    }
}
