using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json.Nodes;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Testing;
using Npgsql;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class ProfileTests(PostgresServer server, CoreApi coreApi)
    : IClassFixture<PostgresServer>, IClassFixture<CoreApi>, IAsyncLifetime
{
    private const string Path = "/v1/me/profile";
    private const string Secret = "do-not-log-me";

    private readonly string _userId = $"cm5{Guid.NewGuid():N}";
    private SocialChatApi _api = null!;

    public ValueTask InitializeAsync() => StartAsync();

    private async ValueTask StartAsync(IReadOnlyDictionary<string, string>? settings = null)
    {
        _api = new SocialChatApi(coreApi, server, settings);
        await _api.Services.MigrateDatabaseAsync(TestContext.Current.CancellationToken);
        using var client = _api.CreateClient();
        await Eventually.IsTrueAsync(async () =>
        {
            using var response = await client.GetAsync("/health/ready", TestContext.Current.CancellationToken);
            return response.IsSuccessStatusCode;
        });
    }

    public ValueTask DisposeAsync() => _api.DisposeAsync();

    /// <summary>For a test that saves one profile many times.</summary>
    private async Task AllowManySavesAsync()
    {
        await _api.DisposeAsync();
        await StartAsync(new Dictionary<string, string> { ["Limits:ProfileSavesPerMinute"] = "1000" });
    }

    [Fact]
    public async Task Saved_profile_is_read_back_in_full()
    {
        var profile = FullProfile();

        var (putStatus, saved) = await SendAsync(HttpMethod.Put, profile);
        var (getStatus, read) = await SendAsync(HttpMethod.Get);

        Assert.Equal(HttpStatusCode.OK, putStatus);
        Assert.Equal(HttpStatusCode.OK, getStatus);
        AssertJson(profile, saved);
        AssertJson(profile, read);
    }

    [Fact]
    public async Task Saving_again_replaces_the_whole_profile()
    {
        await SendAsync(HttpMethod.Put, FullProfile());
        var next = MinimalProfile();
        next["nativeLanguages"] = new JsonArray("en");
        next["learningLanguage"] = "uk";
        next["isDiscoverable"] = false;

        await SendAsync(HttpMethod.Put, next);

        var (_, read) = await SendAsync(HttpMethod.Get);
        next["avatarKey"] = null;
        next["about"] = null;
        next["timeZone"] = null;
        next["interests"] = new JsonArray();
        AssertJson(next, read);
    }

    [Fact]
    public async Task Person_without_a_profile_gets_profile_required()
    {
        var (status, body) = await SendAsync(HttpMethod.Get);

        Assert.Equal(HttpStatusCode.NotFound, status);
        Assert.Equal("PROFILE_REQUIRED", (string?)body["code"]);
        Assert.Null(body["errors"]);
    }

    [Fact]
    public async Task Profile_belongs_only_to_the_caller()
    {
        var profile = MinimalProfile();
        profile["userId"] = "cm5other";
        await SendAsync(HttpMethod.Put, profile);

        var (status, _) = await SendAsync(HttpMethod.Get, userId: "cm5other");

        Assert.Equal(HttpStatusCode.NotFound, status);
        Assert.Equal(1L, await CountAsync("profiles"));
    }

    [Theory]
    [InlineData("GET")]
    [InlineData("PUT")]
    public async Task Profile_needs_sign_in(string method)
    {
        using var client = _api.CreateClient();
        using var request = new HttpRequestMessage(new HttpMethod(method), Path);

        using var response = await client.SendAsync(request, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Every_wrong_field_is_named_and_nothing_is_saved()
    {
        var (status, body) = await SendAsync(HttpMethod.Put, new JsonObject
        {
            ["displayName"] = " ",
            ["avatarKey"] = "https://evil.example/a.png",
            ["about"] = new string('a', 301),
            ["timeZone"] = "Europe/Atlantis",
            ["nativeLanguages"] = new JsonArray("uk", "uk"),
            ["learningLanguage"] = "uk",
            ["learningLevel"] = "B9",
            ["interests"] = new JsonArray("SLEEPING"),
            ["showsPresence"] = true,
        });

        Assert.Equal(HttpStatusCode.BadRequest, status);
        Assert.Equal("VALIDATION_FAILED", (string?)body["code"]);
        Assert.Equal(400, (int?)body["status"]);
        Assert.NotNull(body["type"]);
        Assert.NotNull(body["title"]);
        AssertJson(
            new JsonArray(
                FieldError("displayName", "REQUIRED"),
                FieldError("avatarKey", "NOT_SUPPORTED"),
                FieldError("about", "TOO_LONG"),
                FieldError("timeZone", "NOT_SUPPORTED"),
                FieldError("nativeLanguages", "DUPLICATE"),
                FieldError("learningLanguage", "SAME_AS_NATIVE"),
                FieldError("learningLevel", "NOT_SUPPORTED"),
                FieldError("interests", "NOT_SUPPORTED"),
                FieldError("isDiscoverable", "REQUIRED")),
            body["errors"]);
        Assert.Equal(0L, await CountAsync("profiles"));
    }

    [Theory]
    [InlineData("")]
    [InlineData("null")]
    [InlineData("{")]
    [InlineData("""{"displayName":5}""")]
    [InlineData("""{"displayName":"\ud800"}""")]
    public async Task Unreadable_body_is_a_validation_error_without_fields(string json)
    {
        var (status, body) = await SendAsync(HttpMethod.Put, new StringContent(json, Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, status);
        Assert.Equal("VALIDATION_FAILED", (string?)body["code"]);
        Assert.Empty(body["errors"]!.AsArray());
    }

    [Theory]
    [InlineData("DELETE", "application/json", 2, HttpStatusCode.MethodNotAllowed, "NOT_FOUND")]
    [InlineData("PUT", "text/plain", 2, HttpStatusCode.UnsupportedMediaType, "VALIDATION_FAILED")]
    [InlineData("PUT", "application/json; charset=nothing", 2, HttpStatusCode.UnsupportedMediaType, "VALIDATION_FAILED")]
    [InlineData("PUT", "application/json", 70_000, HttpStatusCode.RequestEntityTooLarge, "VALIDATION_FAILED")]
    [InlineData("PUT", "application/json; charset=\"utf-8\"", 2, HttpStatusCode.UnsupportedMediaType, "VALIDATION_FAILED")]
    [InlineData("PUT", "application/json; charset=UTF-8", 60_000, HttpStatusCode.BadRequest, "VALIDATION_FAILED")]
    public async Task Request_that_cannot_be_used_has_a_code(string method, string type, int length, HttpStatusCode expected, string code)
    {
        var content = new ByteArrayContent(Encoding.UTF8.GetBytes("{}".PadRight(length)));
        content.Headers.TryAddWithoutValidation("Content-Type", type);

        var (status, body) = await SendAsync(new HttpMethod(method), content);

        Assert.Equal(expected, status);
        Assert.Equal(code, (string?)body["code"]);
        Assert.Equal(code == "VALIDATION_FAILED", body["errors"] is not null);
    }

    [Fact]
    public async Task Unexpected_error_has_a_code_and_no_details()
    {
        await ExecuteAsync("ALTER TABLE profile_interests RENAME TO hidden");
        try
        {
            var (status, body) = await SendAsync(HttpMethod.Get);

            Assert.Equal(HttpStatusCode.InternalServerError, status);
            Assert.Equal("INTERNAL_ERROR", (string?)body["code"]);
            Assert.DoesNotContain("profile_interests", body.ToJsonString(), StringComparison.Ordinal);
        }
        finally
        {
            await ExecuteAsync("ALTER TABLE hidden RENAME TO profile_interests");
        }
    }

    [Theory]
    [InlineData("a")]
    [InlineData("😀")]
    public async Task Longest_texts_fit_in_the_database(string character)
    {
        var profile = FullProfile();
        profile["displayName"] = string.Concat(Enumerable.Repeat(character, 80));
        profile["about"] = string.Concat(Enumerable.Repeat(character, 300));
        profile["avatarKey"] = $"images/{new string('a', 100)}.webp";
        profile["interests"] = new JsonArray("ANIMALS", "ART", "BOOKS", "COOKING", "CULTURE", "FAMILY", "FASHION", "FILMS");

        var (status, saved) = await SendAsync(HttpMethod.Put, profile);

        Assert.Equal(HttpStatusCode.OK, status);
        AssertJson(profile, saved);
    }

    [Fact]
    public async Task Parallel_first_saves_leave_one_complete_profile()
    {
        await AllowManySavesAsync();
        JsonObject[] versions = [.. Enumerable.Range(0, 12).Select(Version)];

        var results = await Task.WhenAll(versions.Select(version => SendAsync(HttpMethod.Put, version)));

        Assert.All(results, result => Assert.Equal(HttpStatusCode.OK, result.Status));
        var (_, read) = await SendAsync(HttpMethod.Get);
        Assert.Contains(versions, version => JsonNode.DeepEquals(version, read));
        Assert.Equal(1L, await CountAsync("profiles"));
    }

    [Fact]
    public async Task Many_parallel_saves_of_one_person_leave_connections_for_others()
    {
        await AllowManySavesAsync();
        var profile = MinimalProfile();
        var saves = Task.WhenAll(Enumerable.Range(0, 150).Select(_ => SendAsync(HttpMethod.Put, profile.DeepClone())));
        var mostConnections = 0L;
        while (!saves.IsCompleted)
        {
            var connections = await ExecuteAsync("SELECT count(*) FROM pg_stat_activity WHERE usename = current_user AND pid <> pg_backend_pid()");
            mostConnections = Math.Max(mostConnections, (long)connections!);
        }

        Assert.All(await saves, save => Assert.Equal(HttpStatusCode.OK, save.Status));
        // 20 of the pool and the one of the health check.
        Assert.InRange(mostConnections, 2, 21);
    }

    [Fact]
    public async Task Reads_during_saves_never_see_a_mixed_profile()
    {
        await AllowManySavesAsync();
        JsonObject[] versions = [Version(0), Version(1)];
        await SendAsync(HttpMethod.Put, versions[0]);
        var saves = Task.Run(async () =>
        {
            for (var round = 0; round < 30; round++)
            {
                Assert.Equal(HttpStatusCode.OK, (await SendAsync(HttpMethod.Put, versions[round % 2])).Status);
            }
        }, TestContext.Current.CancellationToken);

        while (!saves.IsCompleted)
        {
            var (_, read) = await SendAsync(HttpMethod.Get);
            Assert.Contains(versions, version => JsonNode.DeepEquals(version, read));
        }

        await saves;
    }

    [Fact]
    public async Task Reading_moves_old_activity_and_keeps_recent_activity()
    {
        await SendAsync(HttpMethod.Put, MinimalProfile());
        var afterSave = await ReadActivityAsync();
        Assert.InRange(afterSave, DateTime.UtcNow.AddMinutes(-5), DateTime.UtcNow.AddMinutes(5));

        await SendAsync(HttpMethod.Get);
        Assert.Equal(afterSave, await ReadActivityAsync());

        await ExecuteAsync($"UPDATE profiles SET last_active_at = now() - interval '2 hours' WHERE user_id = '{_userId}'");
        await SendAsync(HttpMethod.Get);
        Assert.InRange(await ReadActivityAsync(), DateTime.UtcNow.AddMinutes(-5), DateTime.UtcNow.AddMinutes(5));
    }

    [Fact]
    public async Task Activity_never_moves_back()
    {
        await SendAsync(HttpMethod.Put, MinimalProfile());
        await ExecuteAsync($"UPDATE profiles SET last_active_at = now() + interval '1 day' WHERE user_id = '{_userId}'");
        var latest = await ReadActivityAsync();

        await SendAsync(HttpMethod.Put, MinimalProfile());
        Assert.Equal(latest, await ReadActivityAsync());

        await using var scope = _api.Services.CreateAsyncScope();
        var profiles = scope.ServiceProvider.GetRequiredService<IProfileRepository>();
        await profiles.RecordActivityAsync(_userId, latest.AddHours(-1), TestContext.Current.CancellationToken);
        Assert.Equal(latest, await ReadActivityAsync());

        await profiles.RecordActivityAsync(_userId, latest.AddHours(1), TestContext.Current.CancellationToken);
        Assert.Equal(latest.AddHours(1), await ReadActivityAsync());
    }

    [Theory]
    [InlineData("UPDATE profiles SET display_name = repeat('a', 81)", "ck_profiles_display_name")]
    [InlineData("UPDATE profiles SET display_name = ' a'", "ck_profiles_display_name")]
    [InlineData("UPDATE profiles SET about = repeat('a', 301)", "ck_profiles_about")]
    [InlineData("UPDATE profiles SET avatar_key = 'https://evil.example/a.png'", "ck_profiles_avatar_key")]
    [InlineData("UPDATE profiles SET time_zone = 'posix/Europe/Kyiv'", "ck_profiles_time_zone")]
    [InlineData("INSERT INTO profile_languages VALUES ('{0}', 'xx', 'NATIVE', 2, NULL)", "ck_profile_languages_language")]
    [InlineData("INSERT INTO profile_languages VALUES ('{0}', 'de', 'NATIVE', 4, NULL)", "ck_profile_languages_kind")]
    [InlineData("INSERT INTO profile_languages VALUES ('{0}', 'de', 'NATIVE', 2, 'B1')", "ck_profile_languages_kind")]
    [InlineData("INSERT INTO profile_languages VALUES ('{0}', 'de', 'LEARNING', 2, 'B1')", "ck_profile_languages_kind")]
    [InlineData("INSERT INTO profile_languages VALUES ('{0}', 'de', 'LEARNING', 1, 'B1')", "ix_profile_languages_user_id_kind_position")]
    [InlineData("INSERT INTO profile_languages VALUES ('{0}', 'en', 'NATIVE', 2, NULL)", "pk_profile_languages")]
    [InlineData("UPDATE profile_languages SET level = NULL WHERE kind = 'LEARNING'", "ck_profile_languages_kind")]
    [InlineData("UPDATE profile_languages SET level = 'C3' WHERE kind = 'LEARNING'", "ck_profile_languages_level")]
    [InlineData("INSERT INTO profile_interests VALUES ('{0}', 'SLEEPING', 1)", "ck_profile_interests_interest")]
    [InlineData("INSERT INTO profile_interests VALUES ('{0}', 'ART', 9)", "ck_profile_interests_position")]
    public async Task Database_has_the_same_rules(string sql, string constraint)
    {
        await SendAsync(HttpMethod.Put, MinimalProfile());

        var error = await Assert.ThrowsAsync<PostgresException>(() => ExecuteAsync(sql.Replace("{0}", _userId, StringComparison.Ordinal)));

        Assert.Equal(constraint, error.ConstraintName);
    }

    [Fact]
    public async Task Logs_have_no_profile_text_at_the_most_detailed_level()
    {
        var valid = FullProfile();
        valid["displayName"] = Secret;
        valid["about"] = Secret;
        var wrong = new JsonObject
        {
            ["displayName"] = $"{Secret}\0",
            ["about"] = Secret + new string('a', 300),
            ["avatarKey"] = Secret,
            ["timeZone"] = Secret,
            ["nativeLanguages"] = new JsonArray(Secret),
            ["learningLanguage"] = Secret,
            ["learningLevel"] = Secret,
            ["interests"] = new JsonArray(Secret),
        };
        await SendAsync(HttpMethod.Put, valid);
        await SendAsync(HttpMethod.Get);
        var (_, rejection) = await SendAsync(HttpMethod.Put, wrong);
        await SendAsync(HttpMethod.Put, new JsonObject { ["displayName"] = new JsonArray(Secret) });
        await SendAsync(HttpMethod.Put, new JsonObject { ["isDiscoverable"] = Secret });

        Assert.DoesNotContain(Secret, rejection.ToJsonString(), StringComparison.Ordinal);
        Assert.DoesNotContain(_api.Logs.GetSnapshot(), record => Describe(record).Contains(Secret, StringComparison.Ordinal));
    }

    private static JsonObject MinimalProfile() => new()
    {
        ["displayName"] = "Olena",
        ["nativeLanguages"] = new JsonArray("uk"),
        ["learningLanguage"] = "en",
        ["learningLevel"] = "B1",
        ["isDiscoverable"] = true,
        ["showsPresence"] = true,
    };

    private static JsonObject FullProfile()
    {
        var profile = MinimalProfile();
        profile["avatarKey"] = "images/550e8400-e29b-41d4-a716-446655440000.webp";
        profile["about"] = "I work in a bookshop.\nLet us talk 😀";
        profile["timeZone"] = "Europe/Kyiv";
        profile["nativeLanguages"] = new JsonArray("uk", "pl", "de");
        profile["interests"] = new JsonArray("TRAVEL", "BOOKS");
        profile["showsPresence"] = false;
        return profile;
    }

    /// <summary>Profiles that differ in every field, so a mix of two of them equals none.</summary>
    private static JsonObject Version(int number)
    {
        string[] languages = ["uk", "pl", "de", "fr", "es", "it", "pt", "cs", "sk", "nl", "sv", "da", "fi", "et"];
        string[] interests = ["ANIMALS", "ART", "BOOKS", "COOKING", "CULTURE", "FAMILY", "FASHION", "FILMS", "GAMES", "HEALTH", "HISTORY", "MUSIC", "NATURE"];
        var profile = FullProfile();
        profile["displayName"] = $"Version {number}";
        profile["nativeLanguages"] = new JsonArray(languages[number], languages[number + 1]);
        profile["learningLanguage"] = languages[number + 2];
        profile["interests"] = new JsonArray(interests[number], interests[number + 1]);
        return profile;
    }

    private static JsonObject FieldError(string field, string reason) => new() { ["field"] = field, ["reason"] = reason };

    private static void AssertJson(JsonNode expected, JsonNode? actual) =>
        Assert.True(JsonNode.DeepEquals(expected, actual), $"Expected {expected.ToJsonString()}, got {actual?.ToJsonString()}.");

    private Task<(HttpStatusCode Status, JsonNode Body)> SendAsync(HttpMethod method, JsonNode? body = null, string? userId = null) =>
        SendAsync(method, body is null ? null : JsonContent.Create(body), userId);

    private async Task<(HttpStatusCode Status, JsonNode Body)> SendAsync(HttpMethod method, HttpContent? content, string? userId = null)
    {
        using var client = _api.CreateClient();
        using var request = new HttpRequestMessage(method, Path) { Content = content };
        request.Headers.Authorization = new("Bearer", coreApi.Key.Sign(new() { UserId = userId ?? _userId }));
        using var response = await client.SendAsync(request, TestContext.Current.CancellationToken);
        var body = await response.Content.ReadFromJsonAsync<JsonNode>(TestContext.Current.CancellationToken);
        return (response.StatusCode, body!);
    }

    private Task<object?> ExecuteAsync(string sql) => PostgresServer.ExecuteAsync(server.ServiceConnectionString, sql);

    private Task<object?> CountAsync(string table) => ExecuteAsync($"SELECT count(*) FROM {table} WHERE user_id = '{_userId}'");

    private async Task<DateTime> ReadActivityAsync() =>
        (DateTime)(await ExecuteAsync($"SELECT last_active_at FROM profiles WHERE user_id = '{_userId}'"))!;

    private static string Describe(FakeLogRecord record) =>
        $"{record.Message} {record.Exception} {string.Join(' ', record.StructuredState ?? [])}";
}
