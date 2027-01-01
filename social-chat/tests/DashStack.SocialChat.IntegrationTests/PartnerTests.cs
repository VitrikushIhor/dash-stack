using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json.Nodes;
using DashStack.SocialChat.Application.Partners;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Partners;
using DashStack.SocialChat.Domain.Profiles;
using DashStack.SocialChat.Infrastructure;
using DashStack.SocialChat.Infrastructure.Persistence.Partners;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Testing;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class PartnerTests(PostgresServer server, CoreApi coreApi)
    : IClassFixture<PostgresServer>, IClassFixture<CoreApi>, IAsyncLifetime
{
    private const string Path = "/v1/partners";
    private const string Me = "me";

    private static readonly DateTimeOffset Now = TruncateToMicroseconds(DateTimeOffset.UtcNow);

    // Stays today also when midnight passes during a test.
    private static readonly DateTimeOffset Tomorrow = Now.AddDays(1);

    private SocialChatApi _api = null!;

    public async ValueTask InitializeAsync()
    {
        _api = await StartAsync();
        await ExecuteAsync("DELETE FROM profiles; DELETE FROM conversations");
        await SaveAsync(Me, ["uk", "pl"], "en", interests: [Interest.Travel, Interest.Books, Interest.Music]);
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    [Theory]
    [InlineData("language=en", "native")]
    [InlineData("speakers=native&language=en", "native")]
    [InlineData("speakers=all&language=en", "learner-a1", "learner-b1", "native")]
    [InlineData("speakers=all&language=en&level=B1", "learner-b1")]
    [InlineData("speakers=all&language=en&level=C2")]
    [InlineData("speakers=all&language=en&interest=ART", "learner-a1")]
    [InlineData("speakers=all&language=en&level=B1&interest=ART")]
    [InlineData("speakers=native&language=en&interest=FILMS", "native")]
    [InlineData("speakers=all&language=fr", "native")]
    [InlineData("speakers=all&language=fr&level=A2", "native")]
    [InlineData("speakers=native&language=fr")]
    [InlineData("speakers=all&language=uk")]
    [InlineData("speakers=&language=en&level=&interest=&cursor=", "native")]
    public async Task Filters_leave_only_matching_people(string query, params string[] expected)
    {
        await SaveAsync("native", ["de", "en"], "fr", CefrLevel.A2, [Interest.Films]);
        await SaveAsync("learner-a1", ["de"], "en", CefrLevel.A1, [Interest.Art, Interest.Films]);
        await SaveAsync("learner-b1", ["de"], "en", CefrLevel.B1);

        var page = await SearchAsync(query);

        Assert.Equal(expected, Ids(page).Order(StringComparer.Ordinal));
        Assert.Null(page["nextCursor"]);
    }

    [Fact]
    public async Task Result_leaves_out_me_and_hidden_people()
    {
        await SaveAsync("visible", ["de"], "en");
        await SaveAsync("hidden", ["en"], "uk", isDiscoverable: false);

        Assert.Equal(["visible"], Ids(await SearchAsync("speakers=all&language=en")));
    }

    [Fact]
    public async Task Result_leaves_out_people_I_have_a_chat_with_and_keeps_order_and_pages()
    {
        // One chat partner has a smaller ID than me and one a greater one, and the chats are on both pages.
        await SaveManyAsync(40);
        await SaveAsync("a-partner", ["en"], "de", activeAt: Now.AddHours(1));
        await SaveAsync("a-other-chat", ["en"], "de", activeAt: Now.AddMinutes(1));
        foreach (var (first, second) in new[] { ("a-partner", Me), (Me, "person-12"), (Me, "person-35"), ("a-other-chat", "person-20") })
        {
            await ExecuteAsync(
                $"""
                INSERT INTO conversations (id, kind, user_low_id, user_high_id, last_seq, created_at)
                VALUES (gen_random_uuid(), 'DIRECT', '{first}', '{second}', 0, now())
                """);
        }

        var pages = await ReadAllAsync("language=en");

        // The others have two shared interests less.
        string[] expected = [.. Enumerable.Range(10, 40).Select(number => $"person-{number}").Except(["person-12", "person-35"]), "a-other-chat"];
        Assert.Equal([20, 19], pages.Select(page => page.Count));
        Assert.Equal(expected, pages.SelectMany(page => page));
    }

    [Fact]
    public async Task Result_and_profile_show_the_open_request_between_us()
    {
        foreach (var id in new[] { "asked-me", "asked-by-me", "cancelled", "expired", "other-people" })
        {
            await SaveAsync(id, ["en"], "de");
        }

        await InsertRequestAsync("asked-me", Me, "PENDING");
        await InsertRequestAsync(Me, "asked-by-me", "PENDING");
        await InsertRequestAsync(Me, "cancelled", "CANCELLED");
        await InsertRequestAsync(Me, "expired", "PENDING", daysAgo: 15);
        await InsertRequestAsync("other-people", "asked-me", "PENDING");

        var items = (await SearchAsync("language=en"))["items"]!.AsArray().ToDictionary(Id, item => item!);

        Assert.Equal(5, items.Count);
        Assert.Equal("INCOMING", (string?)items["asked-me"]["request"]!["box"]);
        Assert.Equal("OUTGOING", (string?)items["asked-by-me"]["request"]!["box"]);
        Assert.Equal(["box", "expiresAt", "id", "sentAt"], Names(items["asked-me"]["request"]!));
        Assert.All(["cancelled", "expired", "other-people"], id => Assert.Null(items[id]["request"]));
        foreach (var (id, item) in items)
        {
            AssertJson(item, (await SendAsync($"{Path}/{id}")).Body);
        }
    }

    [Fact]
    public async Task Mutual_matches_come_first_then_shared_interests_then_recent_activity()
    {
        Interest[] mine = [Interest.Travel, Interest.Books, Interest.Music, Interest.Films, Interest.Games, Interest.Nature, Interest.Cooking, Interest.Family];
        await SaveAsync(Me, ["uk", "pl"], "en", interests: mine);
        await SaveAsync("bilingual", ["en", "uk"], "de", activeAt: Now.AddDays(-40));
        await SaveAsync("b-same-time", ["en"], "de", activeAt: Now.AddDays(-30));
        await SaveAsync("a-same-time", ["en"], "de", activeAt: Now.AddDays(-30));
        await SaveAsync("recent", ["en"], "de", activeAt: Now);
        await SaveAsync("other-interests", ["en"], "de", interests: [Interest.Art, Interest.Work, Interest.Sport], activeAt: Now.AddDays(-1));
        await SaveAsync("one-shared", ["en"], "de", interests: [Interest.Art, Interest.Books], activeAt: Now.AddDays(-50));
        await SaveAsync("all-shared", ["en"], "de", interests: mine, activeAt: Now.AddDays(-60));
        await SaveAsync("mutual", ["en"], "uk", activeAt: Now.AddDays(-90));
        await SaveAsync("mutual-recent", ["fr", "en"], "pl", activeAt: Now.AddDays(-80));
        await SaveAsync("mutual-shared", ["en"], "pl", interests: [Interest.Music], activeAt: Now.AddDays(-95));

        var items = (await SearchAsync("language=en"))["items"]!.AsArray();

        Assert.Equal(
            ["mutual-shared", "mutual-recent", "mutual", "all-shared", "one-shared", "recent", "other-interests", "a-same-time", "b-same-time", "bilingual"],
            items.Select(Id));
        Assert.Equal([true, true, true, false, false, false, false, false, false, false], items.Select(item => (bool)item!["isMutualMatch"]!));
    }

    [Fact]
    public async Task Learner_who_speaks_my_language_is_not_a_mutual_match()
    {
        await SaveAsync("learner", ["uk"], "en");

        var item = Assert.Single((await SearchAsync("speakers=all&language=en"))["items"]!.AsArray());

        Assert.False((bool)item!["isMutualMatch"]!);
    }

    [Fact]
    public async Task Pages_have_every_person_once_in_order_with_ties_at_the_borders()
    {
        // In the expected order. Each group is equal in everything but the ID, and the borders are inside of groups.
        (string Name, int Count, string Learns, Interest[] Interests, DateTimeOffset ActiveAt)[] groups =
        [
            ("mutual", 25, "uk", [], Now.AddDays(-3)),
            ("shared", 10, "de", [Interest.Books], Now.AddDays(-9)),
            ("later", 1, "de", [], Now.AddDays(-5).AddMicroseconds(1)),
            ("same", 29, "de", [], Now.AddDays(-5)),
        ];
        var expected = new List<string>();
        foreach (var group in groups)
        {
            foreach (var number in Enumerable.Range(10, group.Count))
            {
                expected.Add($"{group.Name}-{number}");
                await SaveAsync(expected[^1], ["en"], group.Learns, interests: group.Interests, activeAt: group.ActiveAt);
            }
        }

        var pages = await ReadAllAsync("language=en");

        Assert.Equal([20, 20, 20, 5], pages.Select(page => page.Count));
        Assert.Equal(expected, pages.SelectMany(page => page));
    }

    [Theory]
    [InlineData(20, 1)]
    [InlineData(21, 2)]
    [InlineData(40, 2)]
    public async Task Last_page_is_never_empty(int people, int expectedPages)
    {
        foreach (var number in Enumerable.Range(1, people))
        {
            await SaveAsync($"person-{number}", ["en"], "de");
        }

        var pages = await ReadAllAsync("language=en");

        Assert.Equal(expectedPages, pages.Count);
        Assert.Equal(people, pages.SelectMany(page => page).Distinct().Count());
    }

    [Theory]
    [InlineData("", "language:REQUIRED")]
    [InlineData("language=", "language:REQUIRED")]
    [InlineData("language=xx", "language:NOT_SUPPORTED")]
    [InlineData("language=EN", "language:NOT_SUPPORTED")]
    [InlineData("language=en&language=en", "language:TOO_MANY")]
    [InlineData("language=en&Language=de", "language:TOO_MANY")]
    [InlineData("language=en&level=B1", "level:NOT_SUPPORTED")]
    [InlineData("speakers=native&language=en&level=B1", "level:NOT_SUPPORTED")]
    [InlineData("speakers=native&language=en&level=B9", "level:NOT_SUPPORTED")]
    [InlineData("speakers=all&language=en&level=A1&level=A2", "level:TOO_MANY")]
    [InlineData("speakers=all&speakers=native&language=en", "speakers:TOO_MANY")]
    [InlineData("language=en&interest=SLEEPING", "interest:NOT_SUPPORTED")]
    [InlineData("language=en&interest=ART&interest=BOOKS", "interest:TOO_MANY")]
    [InlineData("language=en&cursor=broken", "cursor:NOT_SUPPORTED")]
    [InlineData("language=en&cursor=%00%F0%9F%98%80", "cursor:NOT_SUPPORTED")]
    [InlineData("language=en&cursor=a&cursor=b", "cursor:TOO_MANY")]
    [InlineData("speakers=some&language=%00&level=x&interest=%FF&cursor=!", "speakers:NOT_SUPPORTED", "language:NOT_SUPPORTED", "level:NOT_SUPPORTED", "interest:NOT_SUPPORTED", "cursor:NOT_SUPPORTED")]
    public async Task Every_wrong_parameter_is_named_once(string query, params string[] expected)
    {
        await AssertInvalidAsync(query, Me, expected);
    }

    [Fact]
    public async Task Cursor_works_only_for_its_person_and_its_filters()
    {
        await SaveManyAsync(21);
        await SaveAsync("other-viewer", ["uk"], "en");
        const string query = "speakers=all&language=en";
        var cursor = await ReadCursorAsync(query);

        Assert.Equal(2, Ids(await SearchAsync($"{query}&cursor={cursor}")).Count);
        foreach (var otherQuery in new[] { "language=en", "speakers=all&language=de", $"{query}&level=B1", $"{query}&interest=ART" })
        {
            await AssertInvalidAsync($"{otherQuery}&cursor={cursor}", Me, "cursor:NOT_SUPPORTED");
        }

        await AssertInvalidAsync($"{query}&cursor={cursor}", "other-viewer", "cursor:NOT_SUPPORTED");
    }

    [Fact]
    public async Task Changed_cursor_is_rejected_wherever_the_change_is()
    {
        await SaveManyAsync(21);
        var cursor = await ReadCursorAsync("language=en");

        // Not the last character: a part of its bits means nothing.
        for (var index = 0; index < cursor.Length - 1; index += 7)
        {
            var changed = $"{cursor[..index]}{(cursor[index] == 'A' ? 'B' : 'A')}{cursor[(index + 1)..]}";
            await AssertInvalidAsync($"language=en&cursor={changed}", Me, "cursor:NOT_SUPPORTED");
        }

        await AssertInvalidAsync($"language=en&cursor={cursor[..^1]}", Me, "cursor:NOT_SUPPORTED");
        await AssertInvalidAsync($"language=en&cursor={cursor}AAAA", Me, "cursor:NOT_SUPPORTED");
    }

    [Fact]
    public async Task Cursor_works_after_a_restart_and_in_another_instance()
    {
        await SaveManyAsync(21);
        var cursor = await ReadCursorAsync("language=en");

        await using var other = await StartAsync();
        var (status, page) = await SendAsync($"{Path}?language=en&cursor={cursor}", api: other);

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Single(Ids(page));
        // On one machine the instances would also share a folder with keys.
        Assert.NotEqual(0L, await ExecuteAsync("SELECT count(*) FROM data_protection_keys"));
    }

    [Fact]
    public async Task Instances_that_start_together_without_keys_read_the_cursors_of_each_other()
    {
        await SaveManyAsync(21);
        await ExecuteAsync("DELETE FROM data_protection_keys");
        await using var second = await StartAsync();
        await using var third = await StartAsync();
        SocialChatApi[] instances = [_api, second, third];
        Assert.Equal(0L, await ExecuteAsync("SELECT count(*) FROM data_protection_keys"));

        var pages = await Task.WhenAll(instances.Select(api => SendAsync($"{Path}?language=en", api: api)));

        foreach (var page in pages)
        {
            foreach (var api in instances)
            {
                var (status, next) = await SendAsync($"{Path}?language=en&cursor={page.Body["nextCursor"]}", api: api);
                Assert.True(status == HttpStatusCode.OK, next.ToJsonString());
                Assert.Single(Ids(next));
            }
        }
    }

    [Fact]
    public async Task Correct_cursor_is_not_called_wrong_when_the_keys_cannot_be_read()
    {
        await SaveManyAsync(21);
        var cursor = await ReadCursorAsync("language=en");
        await using var other = await StartAsync();

        await ExecuteAsync("ALTER TABLE data_protection_keys RENAME TO hidden");
        try
        {
            var (status, body) = await SendAsync($"{Path}?language=en&cursor={cursor}", api: other);

            Assert.Equal(HttpStatusCode.InternalServerError, status);
            Assert.Equal("INTERNAL_ERROR", (string?)body["code"]);
        }
        finally
        {
            await ExecuteAsync("ALTER TABLE hidden RENAME TO data_protection_keys");
        }

        Assert.Equal(HttpStatusCode.OK, (await SendAsync($"{Path}?language=en&cursor={cursor}", api: other)).Status);
        Assert.Equal(HttpStatusCode.BadRequest, (await SendAsync($"{Path}?language=en&cursor={cursor}AAAA", api: other)).Status);
    }

    [Fact]
    public void Cursor_is_read_when_the_keys_come_back_after_the_first_try()
    {
        var cursors = new PartnerCursors(new UnavailableOnceProtection());
        var cursor = new PartnerCursor(new PartnerFilter(Speakers.All, "en", CefrLevel.B1, Interest.Art), new PartnerPosition(9, Now, "emma"));

        Assert.Equal(cursor, cursors.Read(Me, cursors.Write(Me, cursor)));
    }

    [Fact]
    public async Task Cursor_and_response_hide_the_last_visit_and_the_settings()
    {
        await SaveManyAsync(21);

        var page = await SearchAsync("language=en");

        Assert.Equal(["items", "nextCursor"], Names(page));
        Assert.Equal(["activity", "conversationId", "isMutualMatch", "nextRequestAt", "profile", "request"], Names(page["items"]![0]!));
        Assert.Equal(
            ["about", "avatarKey", "displayName", "interests", "learningLanguage", "learningLevel", "nativeLanguages", "userId"],
            Names(page["items"]![0]!["profile"]!));
        var cursor = (string)page["nextCursor"]!;
        var bytes = Convert.FromBase64String(cursor.Replace('-', '+').Replace('_', '/').PadRight((cursor.Length + 3) / 4 * 4, '='));
        Assert.True(bytes.AsSpan().IndexOf("person"u8) < 0);
        Assert.True(bytes.AsSpan().IndexOf("LastActiveAt"u8) < 0);
        Assert.NotEqual(cursor, await ReadCursorAsync("language=en"));
    }

    [Fact]
    public async Task Activity_is_a_range()
    {
        var today = new DateTimeOffset(DateTime.UtcNow.Date, TimeSpan.Zero);
        await SaveAsync("today", ["en"], "de", activeAt: Tomorrow);
        await SaveAsync("this-week", ["en"], "de", activeAt: today.AddDays(-3));
        await SaveAsync("earlier", ["en"], "de", activeAt: today.AddDays(-10));

        var items = (await SearchAsync("language=en"))["items"]!.AsArray();

        Assert.Equal(["TODAY", "THIS_WEEK", "EARLIER"], items.Select(item => (string?)item!["activity"]));
    }

    [Fact]
    public async Task Number_of_queries_does_not_depend_on_the_number_of_people()
    {
        await SaveAsync("first", ["en"], "de", interests: [Interest.Art]);
        await SearchAsync("language=en");
        var forOnePerson = await CountQueriesAsync(() => SearchAsync("language=en"));
        await SaveManyAsync(25);
        var cursor = await ReadCursorAsync("language=en");

        Assert.Equal(3, forOnePerson);
        Assert.Equal(3, await CountQueriesAsync(() => SearchAsync("language=en")));
        Assert.Equal(3, await CountQueriesAsync(() => SearchAsync($"language=en&cursor={cursor}")));
    }

    [Fact]
    public async Task Searching_moves_old_activity_and_keeps_recent_activity()
    {
        var recent = Now.AddMinutes(-30);
        await SaveAsync(Me, ["uk"], "en", activeAt: recent);
        await ExecuteAsync($"UPDATE profiles SET last_active_at = '{recent:O}'");
        await SearchAsync("language=en");
        Assert.Equal(recent, await ReadMyActivityAsync());

        await ExecuteAsync("UPDATE profiles SET last_active_at = now() - interval '2 hours'");
        await SearchAsync("language=en");
        Assert.InRange(await ReadMyActivityAsync(), DateTimeOffset.UtcNow.AddMinutes(-5), DateTimeOffset.UtcNow.AddMinutes(5));
    }

    [Fact]
    public async Task Person_without_a_profile_gets_profile_required()
    {
        await SaveAsync("emma", ["en"], "uk");

        foreach (var address in new[] { $"{Path}?language=en", $"{Path}/emma", $"{Path}/nobody" })
        {
            var (status, body) = await SendAsync(address, userId: "nobody");

            Assert.Equal(HttpStatusCode.NotFound, status);
            Assert.Equal("PROFILE_REQUIRED", (string?)body["code"]);
        }
    }

    [Fact]
    public async Task Partner_is_shown_in_full()
    {
        await SaveAsync("emma", ["fr", "en", "de"], "uk", CefrLevel.A2, [Interest.Travel, Interest.Cooking], Tomorrow);

        var (status, body) = await SendAsync($"{Path}/emma");

        var expected = new JsonObject
        {
            ["profile"] = new JsonObject
            {
                ["userId"] = "emma",
                ["displayName"] = "Name of emma",
                ["avatarKey"] = "images/1.webp",
                ["about"] = "About emma",
                ["nativeLanguages"] = new JsonArray("fr", "en", "de"),
                ["learningLanguage"] = "uk",
                ["learningLevel"] = "A2",
                ["interests"] = new JsonArray("TRAVEL", "COOKING"),
            },
            ["activity"] = "TODAY",
            ["isMutualMatch"] = true,
            ["request"] = null,
            ["conversationId"] = null,
            ["nextRequestAt"] = null,
        };
        Assert.Equal(HttpStatusCode.OK, status);
        AssertJson(expected, body);
        AssertJson(expected, Assert.Single((await SearchAsync("language=en"))["items"]!.AsArray()));
    }

    [Fact]
    public async Task Hidden_unknown_and_my_own_profile_look_the_same()
    {
        await SaveAsync("hidden", ["en"], "uk", isDiscoverable: false);
        var answers = new List<string>();

        foreach (var id in new[] { "hidden", "unknown", Me, "%F0%9F%98%80", new string('a', 2000) })
        {
            var (status, body) = await SendAsync($"{Path}/{id}");
            Assert.Equal(HttpStatusCode.NotFound, status);
            Assert.Equal("NOT_FOUND", (string?)body["code"]);
            body.AsObject().Remove("traceId");
            answers.Add(body.ToJsonString());
        }

        Assert.Single(answers.Distinct());
    }

    [Theory]
    [InlineData(Path + "?language=en")]
    [InlineData(Path + "/emma")]
    public async Task Partners_need_sign_in(string address)
    {
        using var client = _api.CreateClient();

        using var response = await client.GetAsync(address, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Logs_have_no_cursor_keys_and_no_profile_text_at_the_most_detailed_level()
    {
        await SaveManyAsync(21);
        // Reads the keys again.
        await using var api = await StartAsync();
        var (_, page) = await SendAsync($"{Path}?language=en", api: api);
        var cursor = (string)page["nextCursor"]!;
        await SendAsync($"{Path}?language=en&cursor={cursor}", api: api);
        await SendAsync($"{Path}?language=en&cursor={cursor}A", api: api);
        await SendAsync($"{Path}/person-10", api: api);

        var xml = (string)(await ExecuteAsync("SELECT xml FROM data_protection_keys LIMIT 1"))!;
        var key = xml.Split("<value>")[1].Split("</value>")[0];
        var logs = api.Logs.GetSnapshot().Select(Describe).ToList();

        Assert.NotEmpty(logs);
        Assert.All([cursor, key, "Name of", "About person"], secret =>
            Assert.DoesNotContain(logs, log => log.Contains(secret, StringComparison.Ordinal)));
    }

    private async Task<SocialChatApi> StartAsync()
    {
        var api = new SocialChatApi(coreApi, server);
        await api.Services.MigrateDatabaseAsync(TestContext.Current.CancellationToken);
        using var client = api.CreateClient();
        await Eventually.IsTrueAsync(async () =>
        {
            using var response = await client.GetAsync("/health/ready", TestContext.Current.CancellationToken);
            return response.IsSuccessStatusCode;
        });
        return api;
    }

    private async Task SaveAsync(
        string userId,
        string[] speaks,
        string learns,
        CefrLevel level = CefrLevel.B1,
        Interest[]? interests = null,
        DateTimeOffset? activeAt = null,
        bool isDiscoverable = true)
    {
        var profile = Profile.Create(userId, new ProfileDraft
        {
            DisplayName = $"Name of {userId}",
            AvatarKey = "images/1.webp",
            About = $"About {userId}",
            TimeZone = "Europe/Kyiv",
            NativeLanguages = speaks,
            LearningLanguage = learns,
            LearningLevel = EnumCode.Of(level),
            Interests = [.. (interests ?? []).Select(EnumCode.Of)],
            IsDiscoverable = isDiscoverable,
            ShowsPresence = true,
        });
        await using var scope = _api.Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<IProfileRepository>()
            .SaveAsync(profile.Value!, activeAt ?? Now, TestContext.Current.CancellationToken);
    }

    private async Task SaveManyAsync(int count)
    {
        foreach (var number in Enumerable.Range(10, count))
        {
            await SaveAsync($"person-{number}", ["en"], "de", interests: [Interest.Art, Interest.Books]);
        }
    }

    private Task<object?> InsertRequestAsync(string senderId, string recipientId, string status, int daysAgo = 0) => ExecuteAsync(
        $"""
        INSERT INTO chat_requests (id, sender_id, recipient_id, intro, status, created_at, expires_at)
        VALUES (gen_random_uuid(), '{senderId}', '{recipientId}', 'Long enough text', '{status}',
            now() - interval '{daysAgo * 24} hours', now() - interval '{daysAgo * 24} hours' + interval '336 hours')
        """);

    private async Task<JsonNode> SearchAsync(string query)
    {
        var (status, body) = await SendAsync($"{Path}?{query}");
        Assert.True(status == HttpStatusCode.OK, body.ToJsonString());
        return body;
    }

    private async Task<string> ReadCursorAsync(string query) => (string)(await SearchAsync(query))["nextCursor"]!;

    private async Task<List<List<string>>> ReadAllAsync(string query)
    {
        var pages = new List<List<string>>();
        string? cursor = null;
        do
        {
            var page = await SearchAsync($"{query}&cursor={cursor}");
            pages.Add(Ids(page));
            cursor = (string?)page["nextCursor"];
        }
        while (cursor is not null && pages.Count < 10);

        return pages;
    }

    private async Task AssertInvalidAsync(string query, string userId, params string[] expected)
    {
        var (status, body) = await SendAsync($"{Path}?{query}", userId);

        Assert.Equal(HttpStatusCode.BadRequest, status);
        Assert.Equal("VALIDATION_FAILED", (string?)body["code"]);
        Assert.Equal(expected, body["errors"]!.AsArray().Select(error => $"{error!["field"]}:{error["reason"]}"));
    }

    private async Task<int> CountQueriesAsync(Func<Task> action)
    {
        _api.Logs.Clear();
        await action();
        return _api.Logs.GetSnapshot().Count(record => record.Message.StartsWith("Executed DbCommand", StringComparison.Ordinal));
    }

    private async Task<(HttpStatusCode Status, JsonNode Body)> SendAsync(string address, string userId = Me, SocialChatApi? api = null)
    {
        using var client = (api ?? _api).CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", coreApi.Key.Sign(new() { UserId = userId }));
        using var response = await client.GetAsync(address, TestContext.Current.CancellationToken);
        var body = await response.Content.ReadFromJsonAsync<JsonNode>(TestContext.Current.CancellationToken);
        return (response.StatusCode, body!);
    }

    private Task<object?> ExecuteAsync(string sql) => PostgresServer.ExecuteAsync(server.ServiceConnectionString, sql);

    private async Task<DateTimeOffset> ReadMyActivityAsync() =>
        (DateTime)(await ExecuteAsync($"SELECT last_active_at FROM profiles WHERE user_id = '{Me}'"))!;

    private static List<string> Ids(JsonNode page) => [.. page["items"]!.AsArray().Select(Id)];

    private static string Id(JsonNode? item) => (string)item!["profile"]!["userId"]!;

    private static IEnumerable<string> Names(JsonNode node) => node.AsObject().Select(property => property.Key).Order(StringComparer.Ordinal);

    private static void AssertJson(JsonNode expected, JsonNode? actual) =>
        Assert.True(JsonNode.DeepEquals(expected, actual), $"Expected {expected.ToJsonString()}, got {actual?.ToJsonString()}.");

    // The database has no smaller unit, so an equal time stays equal.
    private static DateTimeOffset TruncateToMicroseconds(DateTimeOffset time) =>
        time.AddTicks(-(time.Ticks % TimeSpan.TicksPerMicrosecond));

    private static string Describe(FakeLogRecord record) =>
        $"{record.Message} {record.Exception} {string.Join(' ', record.StructuredState ?? [])}";

    private sealed class UnavailableOnceProtection : IDataProtectionProvider, IDataProtector
    {
        private bool _wasUnavailable;

        public IDataProtector CreateProtector(string purpose) => this;

        public byte[] Protect(byte[] plaintext) => plaintext;

        public byte[] Unprotect(byte[] protectedData)
        {
            if (_wasUnavailable)
            {
                return protectedData;
            }

            _wasUnavailable = true;
            throw new CryptographicException();
        }
    }
}
