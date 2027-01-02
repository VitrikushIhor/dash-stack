using System.Net;
using System.Text.Json.Nodes;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>Parallel changes through two instances, so nothing in the memory of one can keep the rules.</summary>
public sealed class GroupRaceTests(PostgresServer server, CoreApi coreApi)
    : GroupTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    private const int Rounds = 8;

    private static readonly string[] People = [.. Enumerable.Range(1, 60).Select(number => $"person-{number}")];

    private protected override Dictionary<string, string>? Settings => new(base.Settings!)
    {
        ["Limits:GroupsPerDay"] = "1000",
        ["Limits:GroupInvitesPerDay"] = "1000",
    };

    [Fact]
    public async Task Ten_people_who_accept_the_last_place_at_once_become_one_member_and_nine_open_invites()
    {
        await using var second = await StartAsync(Settings);
        await SaveFriendsAsync("anna", People);
        var group = await CreateAsync("anna", People[..49]);
        // 49 members. More invites than places are possible only when the limit was higher before.
        await ExecuteAsync(
            $"""
            UPDATE group_invites SET status = 'ACCEPTED' WHERE invitee_id <> 'person-49';
            INSERT INTO conversation_members (conversation_id, user_id, kind, role, joined_seq, last_read_seq, joined_at)
            SELECT conversation_id, invitee_id, 'GROUP', 'MEMBER', 0, 0, now() FROM group_invites WHERE status = 'ACCEPTED';
            INSERT INTO group_invites (id, conversation_id, inviter_id, invitee_id, status, created_at, expires_at)
            SELECT gen_random_uuid(), '{group}', 'anna', id, 'PENDING', now(), now() + interval '336 hours' FROM unnest({ArrayOf(People[49..58])}) AS id
            """);
        var invites = await Task.WhenAll(People[48..58].Select(person => InviteIdAsync(person, group)));

        var answers = await AtOnceAsync(second, [.. People[48..58].Select((person, index) => (person, HttpMethod.Post, $"{MyInvites}/{invites[index]}/accept", (JsonNode?)null))]);

        Assert.Single(answers, answer => answer.Status == HttpStatusCode.OK);
        Assert.All(answers.Where(answer => answer.Status != HttpStatusCode.OK), answer => AssertFails(answer, HttpStatusCode.Conflict, "GROUP_FULL"));
        Assert.Equal((50, 9), (await CountMembersAsync(group), await CountAsync($"group_invites WHERE status = 'PENDING'")));

        // The invite of the extra person works as soon as there is a place.
        var waiting = People[48..58].Where((_, index) => answers[index].Status != HttpStatusCode.OK).First();
        await RemoveAsync("anna", group, "person-1");
        await JoinAsync(waiting, group);
        Assert.Equal(50, await CountMembersAsync(group));
    }

    [Fact]
    public async Task Parallel_invites_never_pass_50_people_and_never_make_two_for_one_person()
    {
        await using var second = await StartAsync(Settings);
        await SaveFriendsAsync("anna", People);
        var group = await CreateAsync("anna", People[..40]);

        var same = await AtOnceAsync(second, [.. Enumerable.Repeat(Invite(People[40]), 6)]);
        Assert.All(same, answer => Assert.Equal(HttpStatusCode.OK, answer.Status));
        Assert.Equal(1, await CountAsync("group_invites WHERE invitee_id = 'person-41'"));

        var answers = await AtOnceAsync(second, [.. People[41..].Select(Invite)]);
        Assert.Equal(8, answers.Count(answer => answer.Status == HttpStatusCode.OK));
        Assert.All(answers.Where(answer => answer.Status != HttpStatusCode.OK), answer => AssertFails(answer, HttpStatusCode.Conflict, "GROUP_FULL"));
        Assert.Equal(49, await CountAsync("group_invites"));

        (string, HttpMethod, string, JsonNode?) Invite(string person) =>
            ("anna", HttpMethod.Post, $"{Groups}/{group}/invites", new JsonObject { ["inviteeIds"] = new JsonArray(person) });
    }

    [Fact]
    public async Task Accepting_and_declining_in_many_tabs_has_one_result()
    {
        await using var second = await StartAsync(Settings);
        await SaveFriendsAsync("anna", "ben");
        foreach (var round in Enumerable.Range(1, Rounds))
        {
            var group = await CreateAsync("anna", "ben");
            var invite = await InviteIdAsync("ben", group);
            var withDecline = round % 2 == 0;

            var answers = await AtOnceAsync(second, [.. Enumerable.Range(0, 8).Select(index =>
                ("ben", HttpMethod.Post, $"{MyInvites}/{invite}/{(withDecline && index % 2 == 0 ? "decline" : "accept")}", (JsonNode?)null))]);

            var isMember = await CountMembersAsync(group) == 2;
            Assert.True(isMember || withDecline);
            var (winner, state) = isMember ? (HttpStatusCode.OK, "ACCEPTED") : (HttpStatusCode.NoContent, "DECLINED");
            Assert.Equal(state, await ExecuteAsync($"SELECT status FROM group_invites WHERE id = '{invite}'"));
            Assert.Equal(withDecline ? 4 : 8, answers.Count(answer => answer.Status == winner));
            Assert.All(answers.Where(answer => answer.Status != winner), answer => AssertFails(answer, HttpStatusCode.Conflict, "NO_LONGER_ACTIVE", state: state));
        }
    }

    [Fact]
    public async Task Everyone_leaves_at_once_and_nothing_stays()
    {
        await using var second = await StartAsync(Settings);
        await SaveFriendsAsync("anna", People[..6]);
        foreach (var _ in Enumerable.Range(1, Rounds))
        {
            var group = await CreateWithAsync("anna", People[..5]);
            await InviteAsync("anna", group, People[5]);

            var answers = await AtOnceAsync(second, [.. People[..5].Append("anna").SelectMany(person => Enumerable.Repeat(Leave(person, group), 2))]);

            Assert.Equal((6, 6), (answers.Count(answer => answer.Status == HttpStatusCode.NoContent), answers.Count(answer => answer.Text("code") == "NOT_FOUND")));
            Assert.Equal((0, 0), (await CountAsync("conversations WHERE kind = 'GROUP'"), await CountAsync("group_invites")));
        }
    }

    [Fact]
    public async Task Group_has_one_owner_when_owners_leave_while_others_join()
    {
        await using var second = await StartAsync(Settings);
        await SaveFriendsAsync("anna", People[..6]);
        foreach (var _ in Enumerable.Range(1, Rounds))
        {
            var group = await CreateAsync("anna", People[..6]);
            await JoinAsync(People[0], group);
            var invites = await Task.WhenAll(People[1..6].Select(person => InviteIdAsync(person, group)));

            var answers = await AtOnceAsync(
                second,
                [
                    Leave("anna", group),
                    .. invites.Select((invite, index) => (People[index + 1], HttpMethod.Post, $"{MyInvites}/{invite}/accept", (JsonNode?)null)),
                    Leave(People[0], group),
                ]);

            // When both leave before the first one joins, the group is deleted and the others find nothing.
            if (await CountAsync($"conversations WHERE id = '{group}'") == 0)
            {
                Assert.All(answers[1..6], answer => AssertFails(answer, HttpStatusCode.NotFound, "NOT_FOUND"));
                continue;
            }

            Assert.All(answers, answer => Assert.True((int)answer.Status < 300, answer.ToString()));
            Assert.Equal(5, await CountMembersAsync(group));
            await AssertOneOwnerAsync();
            var members = await DescribeMembersAsync(People[1], group);
            Assert.EndsWith(" OWNER", members.Split(", ")[0], StringComparison.Ordinal);
        }
    }

    [Fact]
    public async Task Join_waits_for_a_message_that_is_being_saved_and_does_not_show_it()
    {
        await SaveFriendsAsync("anna", "ben");
        var group = await CreateAsync("anna", "ben");
        await AddMessagesAsync(group, "anna", 2);
        var invite = await InviteIdAsync("ben", group);
        Task<Answer> joining;
        await using (var held = await LockAsync(group))
        {
            joining = AnswerAsync("ben", invite, "accept");
            await WaitForLockAsync();
            await held.ExecuteAsync(
                $"""
                UPDATE conversations SET last_seq = 4, last_message_at = now() WHERE id = '{group}';
                INSERT INTO messages (id, conversation_id, seq, kind, sender_id, client_message_id, body, created_at)
                VALUES (gen_random_uuid(), '{group}', 4, 'TEXT', 'anna', gen_random_uuid(), 'Before Ben', now())
                """);
            await held.CommitAsync();
        }

        Assert.Equal(HttpStatusCode.OK, (await joining).Status);
        Assert.Equal(4L, await ExecuteAsync($"SELECT joined_seq FROM conversation_members WHERE conversation_id = '{group}' AND user_id = 'ben'"));
        var visible = Assert.Single((await CallAsync("ben", HttpMethod.Get, $"/v1/conversations/{group}/messages")).Body!["items"]!.AsArray())!;
        Assert.Equal((5, "JOINED"), ((int)visible["seq"]!, (string?)visible["event"]));
    }

    [Fact]
    public async Task Person_who_was_removed_while_they_waited_writes_and_changes_nothing()
    {
        await SaveFriendsAsync("anna", "ben");
        var group = await CreateWithAsync("anna", "ben");
        await using var tab = await OpenTabAsync("ben");
        Task<JsonNode> sending;
        Task<Answer> leaving;
        await using (var held = await LockAsync(group))
        {
            sending = tab.SendAsync(group, "Too late", ChatTab.NewId());
            leaving = RemoveAsync("ben", group, "ben");
            await WaitForLockAsync(count: 2);
            await held.ExecuteAsync($"DELETE FROM conversation_members WHERE conversation_id = '{group}' AND user_id = 'ben'");
            await held.CommitAsync();
        }

        Assert.Equal("NOT_FOUND", (string?)(await sending)["error"]!["code"]);
        AssertFails(await leaving, HttpStatusCode.NotFound, "NOT_FOUND");
        // Only what was there before: creating and joining.
        Assert.Equal(2, await CountAsync($"messages WHERE conversation_id = '{group}'"));
    }

    [Fact]
    public async Task Strangers_and_reading_never_wait_for_a_change()
    {
        await SaveFriendsAsync("anna", "ben");
        await SavePeopleAsync("stranger");
        var group = await CreateAsync("anna", "ben");
        var invite = await InviteIdAsync("ben", group);
        await using var held = await LockAsync(group);

        AssertFails(await RenameAsync("stranger", group, "Book club"), HttpStatusCode.NotFound, "NOT_FOUND");
        AssertFails(await RemoveAsync("stranger", group, "anna"), HttpStatusCode.NotFound, "NOT_FOUND");
        AssertFails(await InviteAsync("stranger", group, "ben"), HttpStatusCode.NotFound, "NOT_FOUND");
        AssertFails(await AnswerAsync("stranger", invite, "accept"), HttpStatusCode.NotFound, "NOT_FOUND");
        Assert.Equal(HttpStatusCode.OK, (await MembersAsync("anna", group)).Status);
        Assert.Equal(HttpStatusCode.OK, (await CallAsync("ben", HttpMethod.Get, MyInvites)).Status);
    }

    /// <summary>The same person takes every kind of lock in parallel, which is where a wrong order shows first.</summary>
    [Fact]
    public async Task Owner_who_does_everything_in_many_tabs_gets_no_deadlock()
    {
        await using var second = await StartAsync(Settings);
        await SaveFriendsAsync("anna", People[..10]);
        await SavePeopleAsync(People[10..40]);
        var group = await CreateWithAsync("anna", People[0]);
        await using var tab = await OpenTabAsync("anna", second);
        foreach (var round in Enumerable.Range(0, 10))
        {
            var person = People[1 + (round % 9)];
            var received = await StoreAsync(People[10 + round], "anna");
            var invited = new JsonObject { ["inviteeIds"] = new JsonArray(person) };
            var messages = Enumerable.Range(0, 3).Select(number => tab.SendAsync(group, $"Message {number}", ChatTab.NewId())).ToList();
            messages.Add(tab.MarkAsync(group, 1000));

            var answers = await AtOnceAsync(
                second,
                [
                    .. Enumerable.Range(0, 4).Select(number => ("anna", HttpMethod.Patch, $"{Groups}/{group}", (JsonNode?)new JsonObject { ["title"] = $"Club {round} {number}" })),
                    .. Enumerable.Repeat(("anna", HttpMethod.Post, $"{Groups}/{group}/invites", (JsonNode?)invited), 4),
                    ("anna", HttpMethod.Post, Groups, CreateBody(Title, person)),
                    ("anna", HttpMethod.Post, Path, new JsonObject { ["recipientId"] = People[20 + round], ["intro"] = Intro }),
                    ("anna", HttpMethod.Post, $"{Path}/{received}/accept", null),
                    ("anna", HttpMethod.Delete, $"{Groups}/{group}/members/{person}", null),
                ]);

            Assert.All(answers[..^1], answer => Assert.True((int)answer.Status < 300, answer.ToString()));
            AssertFails(answers[^1], HttpStatusCode.NotFound, "NOT_FOUND");
            Assert.All(await Task.WhenAll(messages), reply => Assert.Null(reply["error"]));
        }
    }

    /// <summary>
    /// Every kind of change at once, and everyone in the group also writes, reads and answers requests. PostgreSQL reports a
    /// deadlock as an error, so an answer of 500 or its own counter would show one.
    /// </summary>
    [Fact]
    public async Task Everything_at_once_has_no_deadlock_and_keeps_every_rule()
    {
        await using var second = await StartAsync(Settings);
        SocialChatApi[] apis = [Api, second];
        string[] people = ["anna", .. People[..7]];
        await SavePeopleAsync([.. people, .. People[20..36]]);
        foreach (var (person, index) in people.Select((person, index) => (person, index)))
        {
            await StoreChatsAsync(person, people[(index + 1)..]);
        }

        var groups = new List<string>();
        foreach (var _ in Enumerable.Range(1, 3))
        {
            var group = await CreateAsync("anna", people[1..]);
            await JoinAsync(people[1], group);
            await JoinAsync(people[2], group);
            groups.Add(group);
        }

        var tabs = new List<ChatTab>();
        foreach (var (person, index) in people.Select((person, index) => (person, index)))
        {
            tabs.Add(await OpenTabAsync(person, apis[index % 2]));
        }

        var codes = await Task.WhenAll(people.SelectMany((person, index) => new[] { ActAsync(person, index, 0), ActAsync(person, index, 1), WriteAsync(tabs[index], index) }));
        await DisposeAsync(tabs);

        TestContext.Current.TestOutputHelper?.WriteLine(string.Join(", ", codes.SelectMany(code => code).CountBy(code => code).OrderBy(pair => pair.Key, StringComparer.Ordinal)));
        Assert.All(codes.SelectMany(code => code), code => Assert.False(code.StartsWith('5') || code.Contains("INTERNAL", StringComparison.Ordinal), code));
        Assert.Equal(0L, await ExecuteAsync("SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()"));
        await AssertOneOwnerAsync();
        Assert.Equal(0, await CountAsync("conversations c WHERE last_seq <> (SELECT count(*) FROM messages m WHERE m.conversation_id = c.id) OR last_seq <> (SELECT coalesce(max(seq), 0) FROM messages m WHERE m.conversation_id = c.id)"));
        Assert.Equal(0, await CountAsync("conversation_members m JOIN conversations c ON c.id = m.conversation_id WHERE m.joined_seq > c.last_seq OR m.last_read_seq > c.last_seq"));

        async Task<List<string>> ActAsync(string person, int index, int part)
        {
            // The same calls in each run. The order between people is what changes.
            var random = new Random((100 * index) + part);
            var found = new List<string>();
            for (var step = 0; step < 40; step++)
            {
                var api = apis[random.Next(2)];
                var group = groups[random.Next(groups.Count)];
                var other = people[random.Next(people.Length)];
                var answer = random.Next(8) switch
                {
                    0 => await CallAsync(api, person, HttpMethod.Patch, $"{Groups}/{group}", new JsonObject { ["title"] = $"Club {step}" }),
                    1 => await CallAsync(api, person, HttpMethod.Delete, $"{Groups}/{group}/members/{other}"),
                    2 => await CallAsync(api, person, HttpMethod.Delete, $"{Groups}/{group}/members/{person}"),
                    3 when part == 0 && step < 30 => await CallAsync(api, person, HttpMethod.Post, Groups, CreateBody(Title, [.. people.Where(id => id != person).Take(3)])),
                    4 => await RequestAndAcceptAsync(api, person, People[20 + random.Next(16)]),
                    5 => await AnswerAllAsync(api, person, random.Next(4) == 0 ? "decline" : "accept"),
                    _ => await CallAsync(api, person, HttpMethod.Post, $"{Groups}/{group}/invites", new JsonObject { ["inviteeIds"] = new JsonArray([.. people.Where(id => id != person).Select(id => (JsonNode)id)]) }),
                };
                found.Add($"{(int)answer.Status} {answer.Text("code")}");
            }

            return found;
        }

        async Task<Answer> RequestAndAcceptAsync(SocialChatApi api, string person, string other)
        {
            var sent = await CallAsync(api, person, HttpMethod.Post, Path, new JsonObject { ["recipientId"] = other, ["intro"] = Intro });
            return sent.Status == HttpStatusCode.Created
                ? await CallAsync(api, other, HttpMethod.Post, $"{Path}/{sent.Text("id")}/accept")
                : sent;
        }

        async Task<Answer> AnswerAllAsync(SocialChatApi api, string person, string answer)
        {
            var list = await CallAsync(api, person, HttpMethod.Get, MyInvites);
            var last = list;
            foreach (var id in list.Ids)
            {
                last = await CallAsync(api, person, HttpMethod.Post, $"{MyInvites}/{id}/{answer}");
            }

            return last;
        }

        async Task<List<string>> WriteAsync(ChatTab tab, int index)
        {
            var random = new Random(index);
            var found = new List<string>();
            for (var step = 0; step < 60; step++)
            {
                var group = groups[random.Next(groups.Count)];
                var reply = random.Next(3) == 0
                    ? await tab.MarkAsync(group, random.Next(1, 50))
                    : await tab.SendAsync(group, $"Message {step}", ChatTab.NewId());
                found.Add($"hub {(string?)reply["error"]?["code"]}");
            }

            return found;
        }
    }

    private static (string, HttpMethod, string, JsonNode?) Leave(string person, string group) => (person, HttpMethod.Delete, $"{Groups}/{group}/members/{person}", null);

    private Task<Answer[]> AtOnceAsync(SocialChatApi second, (string UserId, HttpMethod Method, string Address, JsonNode? Body)[] calls) =>
        Task.WhenAll(calls.Select((call, index) => CallAsync(index % 2 == 0 ? Api : second, call.UserId, call.Method, call.Address, call.Body?.DeepClone())));

    private Task<long> CountMembersAsync(string group) => CountAsync($"conversation_members WHERE conversation_id = '{group}'");

    private async Task AssertOneOwnerAsync() =>
        Assert.Equal(0, await CountAsync("conversations c WHERE kind = 'GROUP' AND (SELECT count(*) FROM conversation_members m WHERE m.conversation_id = c.id AND m.role = 'OWNER') <> 1"));
}
