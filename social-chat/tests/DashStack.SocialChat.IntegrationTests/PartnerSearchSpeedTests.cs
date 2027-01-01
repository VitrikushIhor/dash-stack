using System.Diagnostics;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using DashStack.SocialChat.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Npgsql;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>
/// Partner search with 50,000 profiles. Runs only on request, because the time depends on the machine; the command is in
/// the README.
/// </summary>
public sealed class PartnerSearchSpeedTests(PostgresServer server, CoreApi coreApi, ITestOutputHelper output)
    : IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    private const int Warmup = 20;
    private const int Requests = 200;
    private const int ParallelClients = 4;
    private const double LimitMs = 200;

    // The most popular learned and native languages, and as many shared interests as possible.
    private const string UserId = "viewer";

    // A random seed gives the same data every time. A higher power makes the first items of a list more popular.
    private const string Seed =
        """
        SELECT setseed(0.42);

        CREATE TEMP TABLE people AS
        SELECT
            'user-' || md5(n::text) AS user_id,
            (ARRAY['en','es','uk','de','fr','pl','pt','it','ja','ko','tr','ar','zh','cs','nl','sv','ro','hi','vi','el','hu','fi','da','id','th','he','bg','sr','hr','sk'])[1 + floor(30 * random() ^ 4)::int] AS learning,
            (ARRAY['A1','A2','B1','B2','C1','C2'])[1 + floor(6 * random() ^ 1.3)::int] AS level,
            (ARRAY['en','uk','es','pl','de','pt','tr','fr','ar','it','ro','hi','vi','cs','ja','ko','zh','nl','sv','el','hu','fi','da','id','th','he','bg','sr','hr','sk']) AS natives,
            CASE WHEN random() < 0.75 THEN 1 WHEN random() < 0.8 THEN 2 ELSE 3 END AS native_count,
            floor(9 * random())::int AS interest_count,
            n
        FROM generate_series(1, 50000) AS n;

        INSERT INTO profiles (user_id, display_name, avatar_key, about, time_zone, is_discoverable, shows_presence, last_active_at)
        SELECT user_id, 'Person ' || n, 'images/' || md5(user_id) || '.webp', btrim(left(repeat('I like long talks about books. ', 10), 30 + floor(270 * random())::int)),
            'Europe/Kyiv', random() < 0.92, true, now() - interval '120 days' * random() ^ 3
        FROM people;

        INSERT INTO profile_languages (user_id, language, kind, position, level)
        SELECT user_id, learning, 'LEARNING', 1, level FROM people;

        INSERT INTO profile_languages (user_id, language, kind, position)
        SELECT user_id, language, 'NATIVE', place
        FROM (
            SELECT user_id, native_count, language, row_number() OVER (PARTITION BY user_id ORDER BY pick) AS place
            FROM (
                SELECT user_id, native_count, natives[1 + floor(30 * random() ^ 3)::int] AS language, learning, pick
                FROM people, generate_series(1, 12) AS pick
            ) AS picks
            WHERE language <> learning
            GROUP BY user_id, native_count, language, pick
        ) AS ordered
        WHERE place <= native_count
        ON CONFLICT DO NOTHING;

        INSERT INTO profile_interests (user_id, interest, position)
        SELECT user_id, interest, place
        FROM (
            SELECT user_id, interest_count, interest, row_number() OVER (PARTITION BY user_id ORDER BY random() * popularity) AS place
            FROM people, unnest(ARRAY['TRAVEL','FILMS','MUSIC','BOOKS','COOKING','SPORT','GAMES','TECHNOLOGY','NATURE','ART','CULTURE','HISTORY','WORK','PHOTOGRAPHY','ANIMALS','HEALTH','FAMILY','SCIENCE','FASHION','THEATRE'])
                WITH ORDINALITY AS interests (interest, popularity)
        ) AS ordered
        WHERE place <= interest_count;

        INSERT INTO profiles VALUES ('viewer', 'Viewer', NULL, NULL, NULL, true, true, now());
        INSERT INTO profile_languages VALUES ('viewer', 'en', 'LEARNING', 1, 'B1'), ('viewer', 'uk', 'NATIVE', 1, NULL), ('viewer', 'es', 'NATIVE', 2, NULL), ('viewer', 'pl', 'NATIVE', 3, NULL);
        INSERT INTO profile_interests
        SELECT 'viewer', interest, place
        FROM unnest(ARRAY['TRAVEL','FILMS','MUSIC','BOOKS','COOKING','SPORT','GAMES','TECHNOLOGY']) WITH ORDINALITY AS interests (interest, place);

        -- The viewer is an active person: 300 chats and 40 requests. Everyone else has 2 chats and 3 requests on average.
        CREATE TEMP TABLE pairs AS
        SELECT DISTINCT ON (low, high) low, high, sender, kind FROM (
            SELECT least(a.user_id COLLATE "C", b.user_id COLLATE "C") AS low, greatest(a.user_id COLLATE "C", b.user_id COLLATE "C") AS high, a.user_id AS sender, a.kind
            FROM (
                SELECT 'user-' || md5((1 + floor(50000 * random()))::int::text) AS user_id, (1 + floor(50000 * random()))::int AS other,
                    CASE WHEN n <= 50000 THEN 'CHAT' ELSE 'REQUEST' END AS kind
                FROM generate_series(1, 125000) AS n
                UNION ALL
                SELECT 'viewer', n * 100, CASE WHEN n <= 300 THEN 'CHAT' ELSE 'REQUEST' END FROM generate_series(1, 340) AS n
            ) AS a
            JOIN people AS b ON b.n = a.other
            WHERE a.user_id <> b.user_id
        ) AS picks;

        INSERT INTO conversations (id, kind, user_low_id, user_high_id, last_seq, created_at)
        SELECT gen_random_uuid(), 'DIRECT', low, high, 0, now() FROM pairs WHERE kind = 'CHAT';

        INSERT INTO conversation_members (conversation_id, user_id, kind, role, joined_seq, last_read_seq)
        SELECT id, unnest(ARRAY[user_low_id, user_high_id]), 'DIRECT', 'MEMBER', 0, 0 FROM conversations;

        INSERT INTO chat_requests (id, sender_id, recipient_id, intro, status, created_at, expires_at, conversation_id)
        SELECT gen_random_uuid(), sender, CASE WHEN sender = low THEN high ELSE low END, repeat('Shall we practise together? ', 5) || 'Yes!',
            CASE WHEN chat IS NOT NULL THEN 'ACCEPTED' WHEN pick < 0.6 THEN 'PENDING' WHEN pick < 0.9 THEN 'DECLINED' ELSE 'CANCELLED' END,
            sent, sent + interval '336 hours', chat
        FROM (
            SELECT pairs.*, conversations.id AS chat, random() AS pick, now() - interval '480 hours' * random() AS sent
            FROM pairs LEFT JOIN conversations ON (user_low_id, user_high_id) = (low, high)
        ) AS requests;

        ANALYZE;
        """;

    private static readonly string[] Filters =
    [
        "speakers=all&language=en",
        "speakers=native&language=en",
        "speakers=all&language=en&level=A1",
        "speakers=all&language=en&interest=TRAVEL",
        "speakers=all&language=uk",
        "speakers=all&language=sk&level=C2&interest=THEATRE",
    ];

    [Fact(Explicit = true)]
    public async Task Page_of_50_000_profiles_takes_less_than_200_ms()
    {
        // The detailed logs of other tests would take most of the time, and one person sends every search.
        await using var api = new SocialChatApi(coreApi, server, new Dictionary<string, string>
        {
            ["Limits:SearchesPerMinute"] = "1000000",
            ["Logging:LogLevel:Default"] = "Warning",
            ["Logging:LogLevel:Microsoft.AspNetCore"] = "Warning",
            ["Logging:LogLevel:Microsoft.EntityFrameworkCore.Database.Command"] = "Warning",
        });
        await api.Services.MigrateDatabaseAsync(TestContext.Current.CancellationToken);
        await PostgresServer.ExecuteAsync(server.ServiceConnectionString, Seed);
        await PostgresServer.ExecuteAsync(server.ServiceConnectionString, "VACUUM");
        await WriteDataAsync();
        using var client = api.CreateClient();
        await Eventually.IsTrueAsync(async () => (await client.GetAsync("/health/ready", TestContext.Current.CancellationToken)).IsSuccessStatusCode);
        client.DefaultRequestHeaders.Authorization = new("Bearer", coreApi.Key.Sign(new() { UserId = UserId, Life = TimeSpan.FromHours(1) }));

        var slowest = 0.0;
        foreach (var filter in Filters)
        {
            var second = await SecondPageAsync(client, filter);
            foreach (var (page, address) in new[] { ("first", filter), ("second", second) })
            {
                if (address is not null)
                {
                    await MeasureAsync(client, address, Warmup, 1);
                    var alone = await MeasureAsync(client, address, Requests, 1);
                    var parallel = await MeasureAsync(client, address, Requests, ParallelClients);
                    slowest = Math.Max(slowest, alone.P95);
                    output.WriteLine($"{filter}, {page} page: one client {alone}; {ParallelClients} clients {parallel}");
                }
            }
        }

        foreach (var filter in new[] { Filters[0], Filters[^1] })
        {
            output.WriteLine($"\n{filter}\n{await ExplainAsync(client, filter)}");
        }

        Assert.InRange(slowest, 0, LimitMs);
    }

    private async Task WriteDataAsync()
    {
        foreach (var (name, condition) in new[] { ("speak or learn en", "language = 'en'"), ("speak en", "language = 'en' AND kind = 'NATIVE'"), ("speak or learn uk", "language = 'uk'") })
        {
            output.WriteLine($"{name}: {await PostgresServer.ExecuteAsync(server.ServiceConnectionString, $"SELECT count(*) FROM profile_languages WHERE {condition}")}");
        }

        output.WriteLine($"chats: {await PostgresServer.ExecuteAsync(server.ServiceConnectionString, "SELECT count(*) || ', of the viewer ' || count(*) FILTER (WHERE 'viewer' IN (user_low_id, user_high_id)) FROM conversations")}");
        output.WriteLine($"requests: {await PostgresServer.ExecuteAsync(server.ServiceConnectionString, "SELECT count(*) || ', of the viewer without a chat ' || count(*) FILTER (WHERE 'viewer' IN (user_low_id, user_high_id) AND conversation_id IS NULL) FROM chat_requests")}");
        output.WriteLine($"profiles: {await PostgresServer.ExecuteAsync(server.ServiceConnectionString, "SELECT count(*) FROM profiles")}, without a native language: {await PostgresServer.ExecuteAsync(server.ServiceConnectionString, "SELECT count(*) FROM profiles p WHERE NOT EXISTS (SELECT FROM profile_languages l WHERE l.user_id = p.user_id AND kind = 'NATIVE')")}");
    }

    private static async Task<string?> SecondPageAsync(HttpClient client, string filter)
    {
        var first = await client.GetFromJsonAsync<JsonObject>($"/v1/partners?{filter}", TestContext.Current.CancellationToken);
        return (string?)first!["nextCursor"] is { } cursor ? $"{filter}&cursor={cursor}" : null;
    }

    private static async Task<Times> MeasureAsync(HttpClient client, string filter, int requests, int clients)
    {
        var times = new double[requests];
        var next = -1;
        await Task.WhenAll(Enumerable.Range(0, clients).Select(async _ =>
        {
            while (Interlocked.Increment(ref next) is var index && index < requests)
            {
                var start = Stopwatch.GetTimestamp();
                using var response = await client.GetAsync($"/v1/partners?{filter}", TestContext.Current.CancellationToken);
                times[index] = Stopwatch.GetElapsedTime(start).TotalMilliseconds;
                response.EnsureSuccessStatusCode();
            }
        }));
        Array.Sort(times);
        return new Times(times[requests / 2], times[(int)Math.Ceiling(requests * 0.95) - 1], times[^1]);
    }

    /// <summary>The plan of the query that the service really sends.</summary>
    private async Task<string> ExplainAsync(HttpClient client, string filter)
    {
        using var commands = new SentCommands();
        using (commands.Listen())
        {
            (await client.GetAsync($"/v1/partners?{filter}", TestContext.Current.CancellationToken)).EnsureSuccessStatusCode();
        }

        var search = Assert.Single(commands.All, command => command.CommandText.Contains("LIMIT", StringComparison.Ordinal) && command.CommandText.Contains("GROUP BY", StringComparison.Ordinal));
        await using var connection = new NpgsqlConnection(server.ServiceConnectionString);
        await connection.OpenAsync(TestContext.Current.CancellationToken);
        await using var explain = search.Clone();
        explain.Connection = connection;
        explain.Transaction = null;
        explain.CommandText = $"EXPLAIN (ANALYZE, BUFFERS) {search.CommandText}";
        var lines = new List<string> { search.CommandText, "" };
        await using var reader = await explain.ExecuteReaderAsync(TestContext.Current.CancellationToken);
        while (await reader.ReadAsync(TestContext.Current.CancellationToken))
        {
            lines.Add(reader.GetString(0));
        }

        return string.Join('\n', lines);
    }

    private sealed record Times(double P50, double P95, double Max)
    {
        public override string ToString() => FormattableString.Invariant($"p50 {P50:F0} ms, p95 {P95:F0} ms, max {Max:F0} ms");
    }

    private sealed class SentCommands : IObserver<DiagnosticListener>, IObserver<KeyValuePair<string, object?>>, IDisposable
    {
        private readonly List<IDisposable> _subscriptions = [];

        public List<NpgsqlCommand> All { get; } = [];

        public IDisposable Listen() => DiagnosticListener.AllListeners.Subscribe(this);

        public void OnNext(DiagnosticListener value)
        {
            if (value.Name == DbLoggerCategory.Name)
            {
                _subscriptions.Add(value.Subscribe(this));
            }
        }

        public void OnNext(KeyValuePair<string, object?> value)
        {
            if (value.Value is CommandEventData { Command: NpgsqlCommand command } && value.Key == RelationalEventId.CommandExecuting.Name)
            {
                All.Add(command.Clone());
            }
        }

        public void OnCompleted()
        {
        }

        public void OnError(Exception error)
        {
        }

        public void Dispose()
        {
            _subscriptions.ForEach(subscription => subscription.Dispose());
            All.ForEach(command => command.Dispose());
        }
    }
}
