using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using DashStack.SocialChat.Application.Requests;
using DashStack.SocialChat.Domain;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Testing;
using Npgsql;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>The limits with their default values, unless a test says otherwise.</summary>
public sealed class LimitTests(PostgresServer server, CoreApi coreApi)
    : RequestTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    private const int PerDay = 10;
    private const string SearchAddress = "/v1/partners?language=en";

    private static readonly JsonObject WrongProfile = [];

    [Fact]
    public async Task Eleventh_request_says_when_the_next_one_is_possible()
    {
        await SavePeopleAsync("anna", "ben");
        foreach (var number in Enumerable.Range(1, PerDay))
        {
            await SaveAsync($"person-{number}");
            await RequestAsync("anna", $"person-{number}");
        }

        await PassAsync(TimeSpan.FromHours(3));
        await ExecuteAsync("UPDATE chat_requests SET status = CASE WHEN recipient_id < 'person-4' THEN 'CANCELLED' WHEN recipient_id < 'person-7' THEN 'DECLINED' ELSE 'EXPIRED' END");
        var next = (DateTime)(await ExecuteAsync("SELECT min(created_at) + interval '24 hours' FROM chat_requests"))!;

        using var response = await CallRawAsync(Api, "anna", HttpMethod.Post, Path, Body("ben"));

        await AssertLimitedAsync(response, next, TimeSpan.FromHours(21));
        Assert.Equal(PerDay, await CountAsync("chat_requests"));
        Assert.Equal(HttpStatusCode.Created, (await SendAsync("ben", "anna")).Status);
    }

    [Fact]
    public async Task Next_request_works_exactly_at_the_time_from_the_answer()
    {
        // The clock of the service stands still, and the requests get older.
        var time = new StoppedTime(DateTimeOffset.UtcNow);
        await using var api = new SocialChatApi(CoreApi, Server, time: time);
        await WaitForKeysAsync(api);
        await SavePeopleAsync("anna", "ben");
        await UseDailyLimitAsync("anna");
        var now = time.GetUtcNow();
        await ExecuteAsync(FormattableString.Invariant($"UPDATE chat_requests SET created_at = '{now:O}'::timestamptz - interval '86399.999 seconds', expires_at = '{now:O}'::timestamptz - interval '86399.999 seconds' + interval '336 hours'"));

        using (var early = await CallRawAsync(api, "anna", HttpMethod.Post, Path, Body("ben")))
        {
            Assert.Equal((HttpStatusCode.TooManyRequests, "1"), (early.StatusCode, early.Headers.GetValues("Retry-After").Single()));
        }

        await PassAsync(TimeSpan.FromMilliseconds(1));
        using var exact = await CallRawAsync(api, "anna", HttpMethod.Post, Path, Body("ben"));
        Assert.Equal(HttpStatusCode.Created, exact.StatusCode);
    }

    [Fact]
    public async Task Restart_keeps_the_daily_limit()
    {
        await SavePeopleAsync("anna", "ben");
        await UseDailyLimitAsync("anna");

        await using var restarted = new SocialChatApi(CoreApi, Server);
        await WaitForKeysAsync(restarted);
        using var response = await CallRawAsync(restarted, "anna", HttpMethod.Post, Path, Body("ben"));

        Assert.Equal(HttpStatusCode.TooManyRequests, response.StatusCode);
    }

    [Fact]
    public async Task Failed_attempts_do_not_count_and_keep_their_answers_at_the_limit()
    {
        await SavePeopleAsync("anna", "ben", "friend");
        await SaveAsync("hidden", isDiscoverable: false);
        await AcceptAsync("anna", await RequestAsync("friend", "anna"));
        string[] before = [.. await FailAsync()];
        Assert.Equal(0, await CountAsync("chat_requests WHERE sender_id = 'anna'"));

        await UseDailyLimitAsync("anna");

        Assert.Equal(before, await FailAsync());
        AssertFails(await SendAsync("anna", "person-1"), HttpStatusCode.Conflict, "ALREADY_PENDING", box: "OUTGOING");
        AssertFails(await SendAsync("anna", "ben"), HttpStatusCode.TooManyRequests, "RATE_LIMITED");

        async Task<IEnumerable<string>> FailAsync()
        {
            var answers = new List<string>();
            foreach (var (person, code, queries) in new[] { ("hidden", "NOT_FOUND", 2), ("nobody", "NOT_FOUND", 2), ("friend", "NOT_ALLOWED", 0) })
            {
                Api.Logs.Clear();
                var answer = await SendAsync("anna", person);
                Assert.Equal(code, answer.Text("code"));
                Assert.True(queries == 0 || queries == CountQueries(Api), $"{person}: {CountQueries(Api)}");
                answers.Add(answer.ToString());
            }

            Assert.Equal(answers[0], answers[1]);
            return answers;
        }
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Fifty_parallel_requests_to_different_people_create_ten(bool reachesTheDatabase)
    {
        // Two instances, so nothing in the memory of one can keep the limit.
        var settings = new Dictionary<string, string>();
        if (reachesTheDatabase)
        {
            settings["Limits:RequestAttemptsPerMinute"] = "1000";
        }

        await using var first = new SocialChatApi(CoreApi, Server, settings);
        await using var second = new SocialChatApi(CoreApi, Server, settings);
        await WaitForKeysAsync(first);
        await WaitForKeysAsync(second);
        string[] people = [.. Enumerable.Range(1, 50).Select(number => $"person-{number}")];
        string[] strangers = [.. Enumerable.Range(1, 20).Select(number => $"stranger-{number}")];
        await SavePeopleAsync(["anna", .. people, .. strangers]);

        // Ten people ask Anna while she asks them. So few that she can still reach her limit with any of the others.
        var fromAnna = people.Select((person, index) => SendRawAsync(index % 2 == 0 ? first : second, "anna", person)).ToList();
        var fromPeople = people[..10].Select((person, index) => SendRawAsync(index % 2 == 0 ? second : first, person, "anna")).ToList();
        var fromStrangers = strangers.Select((person, index) => SendRawAsync(index % 2 == 0 ? first : second, person, "anna")).ToList();
        var sent = await Task.WhenAll(fromAnna);
        var received = await Task.WhenAll(fromPeople);

        Assert.Equal(PerDay, sent.Count(code => code == "CREATED"));
        Assert.Equal(PerDay, await CountAsync("chat_requests WHERE sender_id = 'anna'"));
        Assert.All(sent, code => Assert.True(code is "CREATED" or "RATE_LIMITED" or "ALREADY_PENDING", code));
        Assert.All(received, code => Assert.True(code is "CREATED" or "ALREADY_PENDING", code));
        Assert.All(await Task.WhenAll(fromStrangers), code => Assert.Equal("CREATED", code));
    }

    [Fact]
    public async Task Lock_of_a_sender_never_meets_the_lock_of_a_pair()
    {
        await SavePeopleAsync("anna", "ben");
        // Holds every number that a pair could have in common with Anna as a sender.
        await using var connection = new NpgsqlConnection(Server.ServiceConnectionString);
        await connection.OpenAsync(TestContext.Current.CancellationToken);
        await using var hold = new NpgsqlCommand("SELECT pg_advisory_lock((1::bigint << 32) | (hashtext('anna')::bigint & 4294967295)), pg_advisory_lock(hashtext('anna')), pg_advisory_lock(hashtextextended('anna', 0))", connection);
        await hold.ExecuteNonQueryAsync(TestContext.Current.CancellationToken);

        await RequestAsync("anna", "ben");
    }

    [Fact]
    public async Task Only_the_same_sender_waits_for_the_lock_of_a_sender()
    {
        await SavePeopleAsync("anna", "ben", "carl", "dora");
        await using var scope = Api.Services.CreateAsyncScope();
        var requests = scope.ServiceProvider.GetRequiredService<IRequestRepository>();
        Task<Answer> waiting;
        await using (await requests.LockSenderAndPairAsync("anna", UserPair.Of("anna", "dora"), TestContext.Current.CancellationToken))
        {
            await RequestAsync("carl", "anna");
            waiting = SendAsync("anna", "ben");
            await Eventually.IsTrueAsync(async () => await CountAsync("pg_locks WHERE locktype = 'advisory' AND NOT granted") == 1);
            Assert.False(waiting.IsCompleted);
        }

        Assert.Equal(HttpStatusCode.Created, (await waiting).Status);
    }

    [Theory]
    [InlineData("GET", SearchAddress, 60)]
    [InlineData("GET", "/v1/partners?language=wrong", 60)]
    [InlineData("PUT", "/v1/me/profile", 10)]
    [InlineData("POST", Path, 15)]
    public async Task Calls_above_the_limit_of_a_minute_wait_and_take_no_database_connection(string method, string address, int limit)
    {
        var time = new StoppedTime(DateTimeOffset.UtcNow);
        await using var api = new SocialChatApi(CoreApi, Server, time: time);
        await WaitForKeysAsync(api);
        await SavePeopleAsync("anna", "ben");
        var start = time.GetUtcNow();
        var expected = await StatusAsync("anna");
        time.Advance(TimeSpan.FromSeconds(20.5));
        for (var call = 2; call <= limit; call++)
        {
            Assert.Equal(expected, await StatusAsync("anna"));
        }

        if (expected == HttpStatusCode.OK)
        {
            Assert.Contains(api.Logs.GetSnapshot(), record => record.Message.StartsWith("Opening connection", StringComparison.Ordinal));
        }

        api.Logs.Clear();
        using (var limited = await CallAsync("anna", sessionId: "another-session"))
        {
            await AssertLimitedAsync(limited, start.AddMinutes(1).UtcDateTime, TimeSpan.FromSeconds(39.5));
            Assert.Equal("40", limited.Headers.GetValues("Retry-After").Single());
        }

        // Not every line of the database: the call before can still close its connection.
        Assert.DoesNotContain(api.Logs.GetSnapshot(), record => record.Message.StartsWith("Opening connection", StringComparison.Ordinal) || record.Message.StartsWith("Executing DbCommand", StringComparison.Ordinal));
        Assert.DoesNotContain(api.Logs.GetSnapshot(), record => record.Category?.Contains("RateLimiting", StringComparison.Ordinal) == true && Describe(record).Contains("anna", StringComparison.Ordinal));
        Assert.Equal(expected, await StatusAsync("ben"));
        using (var other = await CallRawAsync(api, "anna", HttpMethod.Get, "/v1/me/profile"))
        {
            Assert.Equal(HttpStatusCode.OK, other.StatusCode);
        }

        time.Advance(TimeSpan.FromSeconds(39.5) - TimeSpan.FromTicks(1));
        Assert.Equal(HttpStatusCode.TooManyRequests, await StatusAsync("anna"));
        time.Advance(TimeSpan.FromTicks(1));
        Assert.Equal(expected, await StatusAsync("anna"));
        Assert.Equal(HttpStatusCode.TooManyRequests, await StatusAsync("anna"));

        Task<HttpResponseMessage> CallAsync(string person, string sessionId = "first-session") =>
            CallRawAsync(api, person, new HttpMethod(method), address, method == "GET" ? null : WrongProfile, sessionId);

        async Task<HttpStatusCode> StatusAsync(string person)
        {
            using var response = await CallAsync(person);
            return response.StatusCode;
        }
    }

    [Fact]
    public async Task Every_page_is_a_search_and_opening_a_partner_is_not()
    {
        await using var api = new SocialChatApi(CoreApi, Server, new Dictionary<string, string> { ["Limits:SearchesPerMinute"] = "2" });
        await WaitForKeysAsync(api);
        await SavePeopleAsync(["anna", .. Enumerable.Range(1, 41).Select(number => $"person-{number}")]);
        var address = SearchAddress;
        foreach (var _ in Enumerable.Range(1, 2))
        {
            using var page = await CallRawAsync(api, "anna", HttpMethod.Get, address);
            address = $"{SearchAddress}&cursor={(await ReadAsync(page))["nextCursor"]}";
        }

        using var third = await CallRawAsync(api, "anna", HttpMethod.Get, address);
        using var partner = await CallRawAsync(api, "anna", HttpMethod.Get, "/v1/partners/person-1");

        Assert.Equal((HttpStatusCode.TooManyRequests, HttpStatusCode.OK), (third.StatusCode, partner.StatusCode));
    }

    [Fact]
    public async Task Health_checks_have_no_limit()
    {
        using var client = Api.CreateClient();

        foreach (var _ in Enumerable.Range(1, 100))
        {
            using var response = await client.GetAsync("/health/live", TestContext.Current.CancellationToken);
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        }
    }

    /// <summary>Saves as many requests as a day allows, to person-1, person-2 and so on.</summary>
    private async Task UseDailyLimitAsync(string userId)
    {
        foreach (var number in Enumerable.Range(1, PerDay))
        {
            await SaveAsync($"person-{number}");
            await StoreAsync(userId, $"person-{number}");
        }
    }

    private static JsonObject Body(string recipientId) => new() { ["recipientId"] = recipientId, ["intro"] = Intro };

    private async Task<string> SendRawAsync(SocialChatApi api, string from, string to)
    {
        using var response = await CallRawAsync(api, from, HttpMethod.Post, Path, Body(to));
        return response.StatusCode == HttpStatusCode.Created ? "CREATED" : (string)(await ReadAsync(response))["code"]!;
    }

    private async Task<HttpResponseMessage> CallRawAsync(
        SocialChatApi api,
        string userId,
        HttpMethod method,
        string address,
        JsonObject? body = null,
        string sessionId = "first-session")
    {
        using var client = api.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", CoreApi.Key.Sign(new() { UserId = userId, SessionId = sessionId }));
        using var message = new HttpRequestMessage(method, address) { Content = body is null ? null : JsonContent.Create(body) };
        return await client.SendAsync(message, TestContext.Current.CancellationToken);
    }

    private static async Task<JsonNode> ReadAsync(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<JsonNode>(TestContext.Current.CancellationToken))!;

    private static async Task AssertLimitedAsync(HttpResponseMessage response, DateTime next, TimeSpan wait)
    {
        Assert.Equal((HttpStatusCode.TooManyRequests, "application/problem+json"), (response.StatusCode, response.Content.Headers.ContentType?.MediaType));
        var body = await ReadAsync(response);
        Assert.Equal((429, "RATE_LIMITED"), ((int)body["status"]!, (string?)body["code"]));
        Assert.Equal(["code", "nextAttemptAt", "status", "title", "traceId", "type"], body.AsObject().Select(property => property.Key).Order(StringComparer.Ordinal));
        var nextAttemptAt = (DateTimeOffset)body["nextAttemptAt"]!;
        Assert.Equal((TimeSpan.Zero, 0), (nextAttemptAt.Offset, nextAttemptAt.Ticks % TimeSpan.TicksPerMillisecond));
        Assert.InRange(nextAttemptAt.UtcDateTime - next, TimeSpan.Zero, TimeSpan.FromMilliseconds(1));
        var seconds = int.Parse(response.Headers.GetValues("Retry-After").Single(), System.Globalization.CultureInfo.InvariantCulture);
        Assert.InRange(seconds, wait.TotalSeconds - 60, Math.Ceiling(wait.TotalSeconds));
    }

    private static Task WaitForKeysAsync(SocialChatApi api) => Eventually.IsTrueAsync(async () =>
    {
        using var client = api.CreateClient();
        using var response = await client.GetAsync("/health/ready", TestContext.Current.CancellationToken);
        return response.IsSuccessStatusCode;
    });

    private static int CountQueries(SocialChatApi api) =>
        api.Logs.GetSnapshot().Count(record => record.Message.StartsWith("Executed DbCommand", StringComparison.Ordinal));

    private static string Describe(FakeLogRecord record) => $"{record.Message} {string.Join(' ', record.StructuredState ?? [])}";

    private sealed class StoppedTime(DateTimeOffset start) : TimeProvider
    {
        // Whole milliseconds, like in an answer.
        private long _ticks = start.UtcTicks - (start.UtcTicks % TimeSpan.TicksPerMillisecond);

        public override long TimestampFrequency => TimeSpan.TicksPerSecond;

        public override DateTimeOffset GetUtcNow() => new(Interlocked.Read(ref _ticks), TimeSpan.Zero);

        public override long GetTimestamp() => Interlocked.Read(ref _ticks);

        public void Advance(TimeSpan time) => Interlocked.Add(ref _ticks, time.Ticks);
    }
}
