using System.Net;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>Parallel calls on a real PostgreSQL. Every round has new people.</summary>
public sealed class RequestRaceTests(PostgresServer server, CoreApi coreApi)
    : RequestTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    private const int Rounds = 15;

    [Fact]
    public async Task Two_people_who_ask_each_other_get_one_request_and_one_chat()
    {
        await RepeatAsync(async (first, second) =>
        {
            var answers = await Task.WhenAll(SendAsync(first, second), SendAsync(second, first));

            var sent = Assert.Single(answers, answer => answer.Status == HttpStatusCode.Created);
            AssertFails(Assert.Single(answers, answer => answer != sent), HttpStatusCode.Conflict, "ALREADY_PENDING", box: "INCOMING");
            Assert.Equal(HttpStatusCode.OK, (await AcceptAsync(sent == answers[0] ? second : first, sent.Text("id")!)).Status);
            await AssertChatsAsync(first, second, 1);
        });
    }

    [Fact]
    public async Task Equal_requests_at_the_same_time_create_one()
    {
        await RepeatAsync(async (first, second) =>
        {
            var answers = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => SendAsync(first, second)));

            Assert.Single(answers, answer => answer.Status == HttpStatusCode.Created);
            foreach (var answer in answers.Where(answer => answer.Status != HttpStatusCode.Created))
            {
                AssertFails(answer, HttpStatusCode.Conflict, "ALREADY_PENDING", box: "OUTGOING");
            }

            Assert.Equal(1, await CountAsync($"chat_requests WHERE sender_id = '{first}'"));
        });
    }

    [Fact]
    public async Task Accepting_many_times_at_once_returns_one_chat()
    {
        await RepeatAsync(async (first, second) =>
        {
            var id = await RequestAsync(first, second);

            var answers = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => AcceptAsync(second, id)));

            Assert.All(answers, answer => Assert.True(answer.Status == HttpStatusCode.OK, answer.ToString()));
            Assert.Single(answers.Select(answer => answer.Text("conversationId")).Distinct());
            await AssertChatsAsync(first, second, 1);
        });
    }

    [Fact]
    public async Task Accept_and_cancel_at_the_same_time_have_one_winner()
    {
        await RepeatAsync(async (first, second) =>
        {
            var id = await RequestAsync(first, second);

            var answers = await Task.WhenAll(AcceptAsync(second, id), CancelAsync(first, id));

            await AssertOneWinnerAsync(first, second, answers[0], answers[1], "CANCELLED");
        });
    }

    [Fact]
    public async Task Accept_and_decline_at_the_same_time_have_one_winner()
    {
        await RepeatAsync(async (first, second) =>
        {
            var id = await RequestAsync(first, second);

            var answers = await Task.WhenAll(AcceptAsync(second, id), DeclineAsync(second, id));

            await AssertOneWinnerAsync(first, second, answers[0], answers[1], "DECLINED");
        });
    }

    [Fact]
    public async Task Cancel_and_decline_at_the_same_time_look_like_a_cancel_to_the_sender()
    {
        await RepeatAsync(async (first, second) =>
        {
            var id = await RequestAsync(first, second);

            var answers = await Task.WhenAll(CancelAsync(first, id), DeclineAsync(second, id));

            Assert.Equal(HttpStatusCode.NoContent, answers[0].Status);
            Assert.Contains(answers[1].Status, new[] { HttpStatusCode.NoContent, HttpStatusCode.Conflict });
            Assert.Equal("CANCELLED", await ExecuteAsync($"SELECT status FROM chat_requests WHERE id = '{id}'"));
        });
    }

    [Fact]
    public async Task Accept_at_the_moment_of_expiry_opens_a_chat_or_reports_the_end()
    {
        var accepted = 0;
        var expired = 0;
        var round = 0;
        await RepeatAsync(async (first, second) =>
        {
            var id = await RequestAsync(first, second);
            await ExecuteAsync($"UPDATE chat_requests SET created_at = now() - interval '336 hours' + interval '60 ms', expires_at = now() + interval '60 ms' WHERE id = '{id}'");

            // All at once, in the first rounds just before the end and in the last ones just after it. The recipient also asks
            // back, which replaces the old row as soon as it is over.
            await Task.Delay(20 + (5 * round++), TestContext.Current.CancellationToken);
            var all = await Task.WhenAll([
                .. Enumerable.Range(0, 8).Select(_ => AcceptAsync(second, id)),
                .. Enumerable.Range(0, 4).Select(_ => SendAsync(second, first)),
            ]);

            foreach (var answer in all[..8])
            {
                if (answer.Status == HttpStatusCode.OK)
                {
                    accepted++;
                }
                else
                {
                    AssertFails(answer, HttpStatusCode.Conflict, "NO_LONGER_ACTIVE", state: "EXPIRED");
                    expired++;
                }
            }

            var isOpened = all[..8].Any(answer => answer.Status == HttpStatusCode.OK);
            await AssertChatsAsync(first, second, isOpened ? 1 : 0);
            var created = all[8..].Count(answer => answer.Status == HttpStatusCode.Created);
            Assert.InRange(created, 0, isOpened ? 0 : 1);
            if (!isOpened && created == 0)
            {
                // Every send came just before the end and every accept just after it. The recipient can still ask.
                await RequestAsync(second, first);
            }

            Assert.DoesNotContain(all, answer => (int)answer.Status >= 500);
        });

        TestContext.Current.TestOutputHelper?.WriteLine($"Accepted {accepted}, expired {expired}.");
    }

    [Fact]
    public async Task Expired_row_does_not_block_new_requests_from_both_sides()
    {
        await RepeatAsync(async (first, second) =>
        {
            await RequestAsync(first, second);
            await ExecuteAsync($"UPDATE chat_requests SET created_at = created_at - interval '31 days', expires_at = expires_at - interval '31 days' WHERE sender_id = '{first}'");
            Assert.Equal(1, await CountAsync($"chat_requests WHERE sender_id = '{first}' AND status = 'PENDING'"));

            var answers = await Task.WhenAll(SendAsync(first, second), SendAsync(second, first), SendAsync(first, second));

            Assert.Single(answers, answer => answer.Status == HttpStatusCode.Created);
            Assert.Equal(2, answers.Count(answer => answer.Status == HttpStatusCode.Conflict));
            Assert.Equal(1, await CountAsync($"chat_requests WHERE sender_id IN ('{first}', '{second}') AND status = 'PENDING'"));
        });
    }

    private async Task RepeatAsync(Func<string, string, Task> round)
    {
        foreach (var number in Enumerable.Range(1, Rounds))
        {
            var (first, second) = ($"a-{number}", $"b-{number}");
            await SavePeopleAsync(first, second);
            await round(first, second);
        }

        // No chat of any round misses a member.
        Assert.Equal(0, await CountAsync("conversations c WHERE (SELECT count(*) FROM conversation_members m WHERE m.conversation_id = c.id AND m.user_id IN (c.user_low_id, c.user_high_id)) <> 2"));
        Assert.Equal(2 * await CountAsync("conversations"), await CountAsync("conversation_members"));
        // And every chat has the introduction of its request once.
        Assert.Equal(await CountAsync("conversations"), await CountAsync("messages"));
        Assert.Equal(
            await CountAsync("conversations"),
            await CountAsync("conversations c JOIN chat_requests r ON r.conversation_id = c.id JOIN messages m ON m.conversation_id = c.id WHERE c.last_seq = 1 AND m.seq = 1 AND m.sender_id = r.sender_id AND m.body = r.intro"));
    }

    private async Task AssertOneWinnerAsync(string sender, string recipient, Answer accept, Answer other, string otherState)
    {
        if (accept.Status == HttpStatusCode.OK)
        {
            AssertFails(other, HttpStatusCode.Conflict, "NO_LONGER_ACTIVE", state: "ACCEPTED");
            await AssertChatsAsync(sender, recipient, 1);
        }
        else
        {
            AssertFails(accept, HttpStatusCode.Conflict, "NO_LONGER_ACTIVE", state: otherState);
            Assert.Equal(HttpStatusCode.NoContent, other.Status);
            await AssertChatsAsync(sender, recipient, 0);
        }
    }

    private async Task AssertChatsAsync(string first, string second, int expected) =>
        Assert.Equal(expected, await CountAsync($"conversations WHERE user_low_id = '{first}' AND user_high_id = '{second}'"));
}
