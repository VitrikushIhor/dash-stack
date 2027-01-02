using System.Net;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>Plans of the chat queries with many rows. The automatic indexes of foreign keys are off, so a missing one shows here.</summary>
public sealed class ConversationPlanTests(PostgresServer server, CoreApi coreApi, ITestOutputHelper output)
    : RequestTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    private const string LongChat = "0198b0a0-0000-7000-8000-000000000000";

    // 50,000 chats. The viewer has 50 of them with one message and one more with 20,000. With few rows PostgreSQL reads a
    // whole table on purpose, because that is faster. Each statement has its own time limit.
    private static readonly string[] Seed =
    [
        """
        INSERT INTO conversations (id, kind, user_low_id, user_high_id, last_seq, last_message_at, created_at)
        SELECT gen_random_uuid(), 'DIRECT', CASE WHEN n <= 50 THEN 'a-viewer' ELSE 'b-' || n % 5000 END, 'c-' || n, 1, now() - n * interval '1 minute', now() - interval '60 days'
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
        SELECT gen_random_uuid(), id, seq, 'TEXT', user_low_id, gen_random_uuid(), 'Is it more natural to say "I would like"?', now()
        FROM conversations, generate_series(1, last_seq) AS seq
        WHERE user_low_id = 'a-viewer'
        """,
        "ANALYZE",
    ];

    [Fact]
    public async Task Chat_queries_use_indexes_and_never_read_a_whole_table()
    {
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

        Assert.All([list, next, newest, older, missed, member, one], plan => Assert.DoesNotContain("Seq Scan", plan, StringComparison.Ordinal));
        Assert.All([list, next], plan => Assert.Contains("ix_conversation_members_user_id_conversation_id", plan, StringComparison.Ordinal));
        Assert.All([newest, older, missed], plan =>
        {
            Assert.Contains("ix_messages_conversation_id_seq", plan, StringComparison.Ordinal);
            // The index gives the order, so 51 rows are read and not the whole chat.
            Assert.DoesNotContain("Sort", plan, StringComparison.Ordinal);
        });
    }

    [Fact]
    public async Task One_chat_reads_one_message_also_when_the_statistics_are_older_than_its_growth()
    {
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

        Assert.DoesNotContain("Rows Removed by", plan, StringComparison.Ordinal);
        Assert.Matches(@"ix_messages_conversation_id_seq on messages \w+ +\(.*actual time=\S+ rows=1 loops=1\)", plan);
    }

    private async Task<string> ExplainAsync(string address, string part)
    {
        using var commands = new SentCommands();
        using (commands.Listen(Server.ServiceConnectionString))
        {
            var answer = await CallAsync("a-viewer", HttpMethod.Get, $"/v1/conversations{address}");
            Assert.True(answer.Status == HttpStatusCode.OK, answer.ToString());
        }

        var command = Assert.Single(commands.All, command => command.CommandText.Contains(part, StringComparison.Ordinal));
        var plan = await SentCommands.ExplainAsync(command, Server.ServiceConnectionString);
        output.WriteLine($"{address}\n{command.CommandText}\n\n{plan}\n");
        return plan;
    }
}
