using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class GroupLimitTests(PostgresServer server, CoreApi coreApi)
    : GroupTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    private const int GroupsPerDay = 5;
    private const int InvitesPerDay = 30;

    private static readonly string[] People = [.. Enumerable.Range(1, 40).Select(number => $"person-{number}")];

    [Fact]
    public async Task Sixth_group_waits_also_when_the_others_are_deleted()
    {
        await SaveFriendsAsync("anna", "ben");
        foreach (var _ in Enumerable.Range(1, GroupsPerDay))
        {
            await LeaveAsync("anna", await CreateAsync("anna", "ben"));
        }

        Assert.Equal(0, await CountAsync("conversations WHERE kind = 'GROUP'"));
        await PassInvitesAsync(TimeSpan.FromHours(3));
        var next = (DateTime)(await ExecuteAsync("SELECT min(created_at) + interval '24 hours' FROM group_actions WHERE action = 'CREATE'"))!;

        using var response = await CallRawAsync(Api, "anna", HttpMethod.Post, Groups, CreateBody(Title, "ben"));

        await AssertLimitedAsync(response, "CREATE", next, TimeSpan.FromHours(21));
        Assert.Equal((0, 10), (await CountAsync("conversations WHERE kind = 'GROUP'"), await CountAsync("group_actions")));
        await CreateAsync("ben", "anna");
    }

    [Fact]
    public async Task Invites_count_whatever_happened_to_them()
    {
        await SaveFriendsAsync("anna", People);
        var kept = await CreateAsync("anna", People[..10]);
        await JoinAsync("person-1", kept);
        await RemoveAsync("anna", kept, "person-1");
        await AnswerAsync("person-2", await InviteIdAsync("person-2", kept), "decline");
        await ExecuteAsync("UPDATE group_invites SET status = 'EXPIRED' WHERE invitee_id = 'person-3'; UPDATE group_invites SET status = 'CANCELLED' WHERE invitee_id = 'person-4'");
        await PassInvitesAsync(TimeSpan.FromHours(10));
        var deleted = await CreateAsync("anna", People[..20]);
        await LeaveAsync("anna", deleted);
        await PassInvitesAsync(TimeSpan.FromHours(10));

        // The first 10 leave the window in 4 hours, and the other 20 in 14 hours.
        await AssertWaitAsync(1, hours: 4);
        await AssertWaitAsync(10, hours: 4);
        await AssertWaitAsync(11, hours: 14);
        await AssertWaitAsync(30, hours: 14);
        Assert.Equal(["inviteeIds:TOO_MANY"], Errors(await InviteAsync("anna", kept, People[..31])));
        Assert.Equal(10, await CountAsync("group_invites"));

        await PassInvitesAsync(TimeSpan.FromHours(4));
        await AssertWaitAsync(11, hours: 10);
        Assert.Equal(HttpStatusCode.OK, (await InviteAsync("anna", kept, People[10..20])).Status);
        Assert.Equal(InvitesPerDay, await CountAsync("group_actions WHERE action = 'INVITE'"));

        async Task AssertWaitAsync(int count, int hours)
        {
            var body = new JsonObject { ["inviteeIds"] = CreateBody(null, People[10..(10 + count)])["inviteeIds"]!.DeepClone() };
            using var response = await CallRawAsync(Api, "anna", HttpMethod.Post, $"{Groups}/{kept}/invites", body);
            await AssertLimitedAsync(response, "INVITE", DateTime.UtcNow.AddHours(hours), TimeSpan.FromHours(hours));
        }
    }

    [Theory]
    [InlineData("CREATE")]
    [InlineData("INVITE")]
    public async Task When_both_limits_are_reached_the_answer_names_the_one_that_lasts_longer(string longer)
    {
        await SaveFriendsAsync("anna", "ben");
        var (creates, invites) = longer == "CREATE" ? (5, 9) : (9, 5);
        await StoreActionsAsync("CREATE", GroupsPerDay, TimeSpan.FromHours(creates), "now()");
        await StoreActionsAsync("INVITE", InvitesPerDay, TimeSpan.FromHours(invites), "now()");

        using var response = await CallRawAsync(Api, "anna", HttpMethod.Post, Groups, CreateBody(Title, "ben"));

        await AssertLimitedAsync(response, longer, DateTime.UtcNow.AddHours(19), TimeSpan.FromHours(19));
    }

    [Fact]
    public async Task Next_group_works_exactly_at_the_time_from_the_answer_also_after_a_restart()
    {
        // The clock of the service stands still, and what was counted gets older.
        var time = new StoppedTime(DateTimeOffset.UtcNow);
        await using var api = await StartAsync(Settings, time);
        await SaveFriendsAsync("anna", "ben");
        var now = FormattableString.Invariant($"'{time.GetUtcNow():O}'::timestamptz");
        await StoreActionsAsync("CREATE", GroupsPerDay, TimeSpan.FromHours(24) - TimeSpan.FromMilliseconds(1), now);

        using (var early = await CallRawAsync(api, "anna", HttpMethod.Post, Groups, CreateBody(Title, "ben")))
        {
            Assert.Equal((HttpStatusCode.TooManyRequests, "1"), (early.StatusCode, early.Headers.GetValues("Retry-After").Single()));
        }

        await PassInvitesAsync(TimeSpan.FromMilliseconds(1));
        using var exact = await CallRawAsync(api, "anna", HttpMethod.Post, Groups, CreateBody(Title, "ben"));
        Assert.Equal(HttpStatusCode.Created, exact.StatusCode);
        // Rows that no limit needs any more are gone.
        Assert.Equal(2, await CountAsync("group_actions"));
    }

    [Fact]
    public async Task Failed_attempts_do_not_count_and_keep_their_answers_at_the_limit()
    {
        await SaveFriendsAsync("anna", ["ben", .. People]);
        await SavePeopleAsync("stranger");
        var group = await CreateWithAsync("anna", "ben");
        await InviteAsync("anna", group, "person-1");
        await ExecuteAsync("DELETE FROM group_actions");
        var before = await FailAsync();
        Assert.Equal(0, await CountAsync("group_actions"));

        await StoreActionsAsync("CREATE", GroupsPerDay, TimeSpan.Zero, "now()");
        await StoreActionsAsync("INVITE", InvitesPerDay, TimeSpan.Zero, "now()");

        Assert.Equal(before, await FailAsync());
        // Needs no new invite, so it works.
        Assert.Equal(HttpStatusCode.OK, (await InviteAsync("anna", group, "ben", "person-1")).Status);
        AssertFails(await InviteAsync("anna", group, "person-2"), HttpStatusCode.TooManyRequests, "RATE_LIMITED");

        async Task<List<string>> FailAsync()
        {
            var answers = new List<string>();
            foreach (var (answer, code) in new[]
            {
                (await TryCreateAsync("anna", "No", "ben"), "VALIDATION_FAILED"),
                (await TryCreateAsync("anna", Title, "ben", "stranger"), "NOT_ALLOWED"),
                (await InviteAsync("anna", group, "stranger"), "NOT_ALLOWED"),
                (await InviteAsync("anna", UnknownId, "person-2"), "NOT_FOUND"),
                (await InviteAsync("ben", group, "anna"), "NOT_ALLOWED"),
            })
            {
                Assert.Equal(code, answer.Text("code"));
                answers.Add(answer.ToString());
            }

            return answers;
        }
    }

    [Fact]
    public async Task Changes_of_groups_have_one_limit_of_a_minute_and_answers_to_invites_have_none()
    {
        var time = new StoppedTime(DateTimeOffset.UtcNow);
        await using var api = await StartAsync(time: time);
        await SavePeopleAsync("anna", "ben");
        (HttpMethod, string)[] calls =
        [
            (HttpMethod.Post, Groups),
            (HttpMethod.Patch, $"{Groups}/{UnknownId}"),
            (HttpMethod.Post, $"{Groups}/{UnknownId}/invites"),
            (HttpMethod.Delete, $"{Groups}/{UnknownId}/members/ben"),
        ];
        var start = time.GetUtcNow();
        for (var call = 0; call < 15; call++)
        {
            Assert.NotEqual(HttpStatusCode.TooManyRequests, await StatusAsync("anna", calls[call % calls.Length]));
        }

        time.Advance(TimeSpan.FromSeconds(20));
        foreach (var call in calls)
        {
            Assert.Equal(HttpStatusCode.TooManyRequests, await StatusAsync("anna", call));
        }

        Assert.NotEqual(HttpStatusCode.TooManyRequests, await StatusAsync("ben", calls[0]));
        foreach (var _ in Enumerable.Range(1, 20))
        {
            Assert.Equal(HttpStatusCode.NotFound, await StatusAsync("anna", (HttpMethod.Post, $"{MyInvites}/{UnknownId}/accept")));
            Assert.Equal(HttpStatusCode.NotFound, await StatusAsync("anna", (HttpMethod.Post, $"{MyInvites}/{UnknownId}/decline")));
            Assert.Equal(HttpStatusCode.NotFound, await StatusAsync("anna", (HttpMethod.Get, $"{Groups}/{UnknownId}/members")));
        }

        using (var limited = await CallRawAsync(api, "anna", HttpMethod.Post, Groups, []))
        {
            await AssertLimitedAsync(limited, null, start.AddMinutes(1).UtcDateTime, TimeSpan.FromSeconds(40));
        }

        time.Advance(TimeSpan.FromSeconds(40));
        Assert.NotEqual(HttpStatusCode.TooManyRequests, await StatusAsync("anna", calls[0]));

        async Task<HttpStatusCode> StatusAsync(string userId, (HttpMethod Method, string Address) call)
        {
            var hasBody = call.Method == HttpMethod.Patch || call.Address == Groups || call.Address.EndsWith("/invites", StringComparison.Ordinal);
            using var response = await CallRawAsync(api, userId, call.Method, call.Address, hasBody ? [] : null);
            return response.StatusCode;
        }
    }

    [Fact]
    public async Task Parallel_calls_on_two_instances_never_pass_a_limit_of_a_day()
    {
        await using var second = await StartAsync(Settings);
        SocialChatApi[] apis = [Api, second];
        await SaveFriendsAsync("anna", People);
        await SavePeopleAsync("ben");
        await StoreChatsAsync("ben", People);

        var created = await Task.WhenAll(Enumerable.Range(0, 20).Select(index =>
            CallAsync(apis[index % 2], "anna", HttpMethod.Post, Groups, CreateBody(Title, People[index]))));
        Assert.Equal(GroupsPerDay, created.Count(answer => answer.Status == HttpStatusCode.Created));
        Assert.Equal(20 - GroupsPerDay, created.Count(answer => answer.Text("code") == "RATE_LIMITED"));

        // Each in its own group, because calls about one group already follow one another.
        var groups = await Task.WhenAll(People.Select(_ => StoreGroupAsync(Title, ("ben", 0))));
        await ExecuteAsync($"UPDATE conversation_members SET role = 'OWNER' WHERE conversation_id = ANY ({ArrayOf(groups)}::uuid[])");
        var invited = await Task.WhenAll(People.Select((person, index) =>
            CallAsync(apis[index % 2], "ben", HttpMethod.Post, $"{Groups}/{groups[index]}/invites", new JsonObject { ["inviteeIds"] = new JsonArray(person) })));
        Assert.Equal(InvitesPerDay, invited.Count(answer => answer.Status == HttpStatusCode.OK));
        Assert.Equal(People.Length - InvitesPerDay, invited.Count(answer => answer.Text("code") == "RATE_LIMITED"));
        Assert.Equal(InvitesPerDay, await CountAsync("group_invites WHERE inviter_id = 'ben'"));
    }

    private Task<object?> StoreActionsAsync(string action, int count, TimeSpan age, string now) => ExecuteAsync(FormattableString.Invariant(
        $"INSERT INTO group_actions (id, user_id, action, created_at) SELECT gen_random_uuid(), 'anna', '{action}', {now} - interval '{age.TotalSeconds} seconds' FROM generate_series(1, {count})"));

    private async Task<HttpResponseMessage> CallRawAsync(SocialChatApi api, string userId, HttpMethod method, string address, JsonObject? body)
    {
        using var client = api.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", CoreApi.Key.Sign(new() { UserId = userId }));
        using var message = new HttpRequestMessage(method, address) { Content = body is null ? null : JsonContent.Create(body) };
        return await client.SendAsync(message, Cancellation);
    }

    private static async Task AssertLimitedAsync(HttpResponseMessage response, string? action, DateTime next, TimeSpan wait)
    {
        Assert.Equal(HttpStatusCode.TooManyRequests, response.StatusCode);
        var body = (await response.Content.ReadFromJsonAsync<JsonObject>(Cancellation))!;
        Assert.Equal(("RATE_LIMITED", action), ((string?)body["code"], (string?)body["limitedAction"]));
        Assert.Equal(action is not null, body.ContainsKey("limitedAction"));
        Assert.InRange(((DateTimeOffset)body["nextAttemptAt"]!).UtcDateTime - next, TimeSpan.FromSeconds(-60), TimeSpan.FromSeconds(1));
        var seconds = int.Parse(response.Headers.GetValues("Retry-After").Single(), CultureInfo.InvariantCulture);
        Assert.InRange(seconds, wait.TotalSeconds - 60, Math.Ceiling(wait.TotalSeconds));
    }
}
