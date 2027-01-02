using System.Globalization;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>Plans of every statement about groups with many rows.</summary>
public sealed class GroupPlanTests(PostgresServer server, CoreApi coreApi, ITestOutputHelper output)
    : GroupTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    private const string Group = "0198b0a0-0000-7000-8000-000000000001";

    // 60,000 people, 80,000 groups of 5. A quarter of them has 5 messages and 5 invites each. Person 1 owns 50 groups, one of them with 30 members and 20,000 messages, has a chat
    // with 50 people and 60 open invites. Each statement has its own time limit.
    private static readonly string[] Seed =
    [
        "INSERT INTO profiles SELECT 'p-' || n, 'Person ' || n, NULL, NULL, NULL, true, true, now() FROM generate_series(1, 60000) AS n",
        "INSERT INTO profile_languages (user_id, language, kind, position, level) SELECT user_id, 'en', 'NATIVE', 1, NULL FROM profiles UNION ALL SELECT user_id, 'uk', 'LEARNING', 1, 'A1' FROM profiles",
        "INSERT INTO profile_interests (user_id, interest, position) SELECT user_id, 'ART', 1 FROM profiles",
        $"""
        INSERT INTO conversations (id, kind, title, last_seq, last_message_at, created_at)
        SELECT CASE WHEN n = 1 THEN '{Group}'::uuid ELSE gen_random_uuid() END, 'GROUP', 'Group ' || n, 5, now(), now() - n * interval '1 minute' FROM generate_series(1, 80000) AS n
        """,
        $"""
        INSERT INTO conversation_members (conversation_id, user_id, kind, role, joined_seq, last_read_seq, joined_at)
        SELECT id, 'p-' || CASE WHEN n <= 50 AND place = 0 THEN 1 ELSE 100 + (n * 7 + place * 13) % 19000 END, 'GROUP', CASE WHEN place = 0 THEN 'OWNER' ELSE 'MEMBER' END, 0, 0, created_at + place * interval '1 second'
        FROM (SELECT id, created_at, substr(title, 7)::int AS n FROM conversations) AS chats, generate_series(0, CASE WHEN id = '{Group}' THEN 29 ELSE 4 END) AS place
        """,
        """
        INSERT INTO messages (id, conversation_id, seq, kind, sender_id, client_message_id, body, created_at)
        SELECT gen_random_uuid(), id, seq, 'TEXT', 'p-' || seq, gen_random_uuid(), 'Hello', now() FROM conversations, generate_series(1, 5) AS seq WHERE created_at > now() - interval '20000 minutes'
        """,
        $"""
        INSERT INTO messages (id, conversation_id, seq, kind, sender_id, client_message_id, body, created_at)
        SELECT gen_random_uuid(), '{Group}', seq, 'TEXT', 'p-' || CASE WHEN seq % 3 = 0 THEN 1 ELSE 107 + seq % 3 * 13 END, gen_random_uuid(), 'Hello', now() FROM generate_series(6, 20000) AS seq
        """,
        $"UPDATE conversations SET last_seq = 20000 WHERE id = '{Group}'",
        """
        INSERT INTO conversations (id, kind, user_low_id, user_high_id, last_seq, created_at)
        SELECT gen_random_uuid(), 'DIRECT', least(low COLLATE "C", high), greatest(low COLLATE "C", high), 0, now()
        FROM (SELECT CASE WHEN n <= 50 THEN 'p-1' ELSE 'p-' || n % 5000 + 100 END AS low, 'p-' || n + 19000 - n / 1000 * 1000 AS high, n FROM generate_series(1, 20000) AS n) AS pairs
        WHERE low <> high
        ON CONFLICT DO NOTHING
        """,
        """
        INSERT INTO conversation_members (conversation_id, user_id, kind, role, joined_seq, last_read_seq, joined_at)
        SELECT id, unnest(ARRAY[user_low_id, user_high_id]), 'DIRECT', 'MEMBER', 0, 0, created_at FROM conversations WHERE kind = 'DIRECT'
        """,
        """
        INSERT INTO group_invites (id, conversation_id, inviter_id, invitee_id, status, created_at, expires_at)
        SELECT gen_random_uuid(), id, 'p-0', 'p-' || CASE WHEN n BETWEEN 101 AND 160 AND place = 0 THEN 1 ELSE 1 + (n * 11 + place * 17) % 19000 END, CASE WHEN n % 4 = 0 THEN 'DECLINED' WHEN n % 4 = 1 AND place > 0 THEN 'ACCEPTED' ELSE 'PENDING' END, created_at, created_at + interval '336 hours'
        FROM (SELECT id, now() - n * interval '1 minute' AS created_at, n FROM (SELECT id, substr(title, 7)::int AS n FROM conversations WHERE kind = 'GROUP') AS numbered WHERE n <= 20000) AS chats, generate_series(0, 4) AS place
        """,
        // Person 1 also got 5,000 invites in the two years before.
        """
        INSERT INTO group_invites (id, conversation_id, inviter_id, invitee_id, status, created_at, expires_at)
        SELECT gen_random_uuid(), id, 'p-0', 'p-1', 'PENDING', sent_at, sent_at + interval '336 hours'
        FROM (SELECT id, now() - interval '400 hours' - row_number() OVER () * interval '3 hours' AS sent_at FROM conversations WHERE kind = 'GROUP' AND created_at < now() - interval '20001 minutes' LIMIT 5000) AS chats
        """,
        "INSERT INTO group_actions (id, user_id, action, created_at) SELECT gen_random_uuid(), 'p-' || n % 5000, CASE WHEN n % 6 = 0 THEN 'CREATE' ELSE 'INVITE' END, now() - n * interval '1 second' FROM generate_series(1, 50000) AS n",
        """
        INSERT INTO chat_requests (id, sender_id, recipient_id, intro, status, created_at, expires_at)
        SELECT gen_random_uuid(), 'p-' || n, 'p-' || n + 1, 'Shall we practise together?', 'PENDING', now(), now() + interval '336 hours' FROM generate_series(1, 20000) AS n
        """,
        "ANALYZE",
    ];

    [Fact]
    public async Task Statements_about_groups_use_indexes_and_never_read_a_whole_table()
    {
        // Statistics and the size of the tables stay after DELETE, and the plans depend on them.
        await ExecuteAsync("TRUNCATE conversations, profiles, group_actions CASCADE");
        foreach (var statement in Seed)
        {
            await ExecuteAsync(statement);
        }

        var invites = (await CallAsync("p-1", HttpMethod.Get, MyInvites)).Body!;
        Assert.InRange((int)invites["totalCount"]!, 40, 60);
        var invite = (string)invites["items"]![0]!["id"]!;
        var second = (string)invites["items"]![1]!["id"]!;
        var friend = (string)(await ExecuteAsync("SELECT user_high_id FROM conversations WHERE user_low_id = 'p-1' AND NOT EXISTS (SELECT FROM group_invites WHERE invitee_id = user_high_id) LIMIT 1"))!;

        // The owner opens the group with 20,000 unread messages.
        await using var tab = await OpenTabAsync("p-1");
        var mark = await ExplainAsync(() => tab.ReadAsync(Group, 20000));
        Assert.Equal(2, mark.Count);
        foreach (var (command, plan) in mark)
        {
            output.WriteLine($"MarkRead\n{command}\n\n{plan}\n");
            Assert.DoesNotContain("Seq Scan", plan, StringComparison.Ordinal);
            Assert.All(Regex.Matches(plan, @" rows=(?<rows>\d+) loops=").Select(node => Read(node.Groups["rows"].Value)), rows => Assert.InRange(rows, 0, 50));
        }

        var wrong = new List<string>();
        var readInvites = 0;
        foreach (var (method, address, body) in new (HttpMethod, string, JsonNode?)[]
        {
            (HttpMethod.Get, "/v1/conversations?kind=GROUP", null),
            (HttpMethod.Get, $"/v1/conversations/{Group}", null),
            (HttpMethod.Get, $"/v1/conversations/{Group}/messages", null),
            (HttpMethod.Get, "/v1/me/counters", null),
            (HttpMethod.Get, MyInvites, null),
            (HttpMethod.Get, $"{MyInvites}?cursor={invites["nextCursor"]}", null),
            (HttpMethod.Get, $"{Groups}/{Group}/members", null),
            (HttpMethod.Get, $"{Groups}/{Group}/invites", null),
            (HttpMethod.Post, $"{Groups}/{Group}/invites", new JsonObject { ["inviteeIds"] = new JsonArray(friend) }),
            (HttpMethod.Post, Groups, CreateBody(Title, friend)),
            (HttpMethod.Post, $"{MyInvites}/{invite}/accept", null),
            (HttpMethod.Post, $"{MyInvites}/{second}/decline", null),
            (HttpMethod.Patch, $"{Groups}/{Group}", new JsonObject { ["title"] = "Book club" }),
            (HttpMethod.Delete, $"{Groups}/{Group}/members/p-1", null),
        })
        {
            foreach (var (command, plan) in await ExplainCallAsync(method, address, body))
            {
                output.WriteLine($"{method} {address}\n{command}\n\n{plan}\n");
                if (plan.Contains("Seq Scan", StringComparison.Ordinal))
                {
                    wrong.Add($"{method} {address}\n{command}\n\n{plan}");
                }

                if (method == HttpMethod.Get && !address.StartsWith(Groups + "/", StringComparison.Ordinal) && command.Contains("group_invites", StringComparison.Ordinal))
                {
                    Assert.InRange(CountInvitesRead(plan), 1, 150);
                    readInvites++;
                }
            }
        }

        // The counter, and the list and its number for two pages.
        Assert.Equal(5, readInvites);
        Assert.True(wrong is [], string.Join("\n\n", wrong));
    }

    private static long CountInvitesRead(string plan) => Regex
        .Matches(plan, @" on group_invites .*actual time=\S+ rows=(?<rows>\d+) loops=1\)(\n(?! *->)[^\n]*)*")
        .Sum(node => Read(node.Groups["rows"].Value) + Read(Regex.Match(node.Value, @"Rows Removed by Filter: (\d+)").Groups[1].Value));

    private static long Read(string number) => number is "" ? 0 : long.Parse(number, CultureInfo.InvariantCulture);

    private Task<List<(string Command, string Plan)>> ExplainCallAsync(HttpMethod method, string address, JsonNode? body) => ExplainAsync(async () =>
    {
        var answer = await CallAsync("p-1", method, address, body);
        Assert.True((int)answer.Status < 300, $"{method} {address} {answer}");
    });

    private async Task<List<(string Command, string Plan)>> ExplainAsync(Func<Task> call)
    {
        using var commands = new SentCommands();
        using (commands.Listen(Server.ServiceConnectionString))
        {
            await call();
        }

        var plans = new List<(string, string)>();
        // An INSERT reads nothing, and a second one would fail.
        foreach (var command in commands.All.Where(command => !command.CommandText.StartsWith("INSERT", StringComparison.Ordinal)))
        {
            plans.Add((command.CommandText, await SentCommands.ExplainAsync(command, Server.ServiceConnectionString)));
        }

        Assert.NotEmpty(plans);
        return plans;
    }
}
