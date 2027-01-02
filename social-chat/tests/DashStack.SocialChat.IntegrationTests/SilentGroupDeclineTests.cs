using System.Net;
using System.Text.RegularExpressions;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>
/// Anna has two equal groups. In one the invited person says nothing, in the other they decline. Every route must give Anna
/// the same answer about both, at every moment.
/// </summary>
public sealed class SilentGroupDeclineTests(PostgresServer server, CoreApi coreApi)
    : GroupTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    private const string Silent = "silent";
    private const string Declines = "declines";

    private static readonly Regex MessageId = new("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}");

    // Anna and two invited people fill the group, so a free place shows at once.
    private protected override Dictionary<string, string>? Settings => new(base.Settings!) { ["Limits:PeoplePerGroup"] = "3" };

    [Fact]
    public async Task Owner_gets_the_same_answers_for_a_decline_and_for_silence()
    {
        await SaveFriendsAsync("anna", Silent, Declines, "ben", "carl");
        var silentGroup = await CreateAsync("anna", Silent, "ben");
        var declinedGroup = await CreateAsync("anna", Declines, "ben");
        await JoinAsync("ben", silentGroup);
        await JoinAsync("ben", declinedGroup);
        // The same moment for both, so the times can be compared too.
        await ExecuteAsync("UPDATE group_invites SET created_at = now(), expires_at = now() + interval '336 hours'; UPDATE conversations SET created_at = now(), last_message_at = now() WHERE kind = 'GROUP'; UPDATE messages SET created_at = now()");
        await using var anna = await OpenTabAsync("anna");
        var before = await ReadEverythingAsync(declinedGroup, Declines);

        Assert.Equal(HttpStatusCode.NoContent, (await AnswerAsync(Declines, await InviteIdAsync(Declines, declinedGroup), "decline")).Status);

        Assert.Equal(before, await ReadEverythingAsync(declinedGroup, Declines));
        foreach (var (days, isOpen) in new[] { (0, true), (13, true), (1, false) })
        {
            await PassInvitesAsync(TimeSpan.FromDays(days));
            var silent = await ReadEverythingAsync(silentGroup, Silent, isOpen);
            var declined = await ReadEverythingAsync(declinedGroup, Declines, isOpen);

            Assert.Equal(silent, declined);
            Assert.Equal(isOpen, silent[0].Contains("\"displayName\"", StringComparison.Ordinal));
            Assert.Equal(isOpen, silent.Exists(answer => answer.Contains("GROUP_FULL", StringComparison.Ordinal)));
        }

        foreach (var (group, person) in new[] { (silentGroup, Silent), (declinedGroup, Declines) })
        {
            Assert.Equal(HttpStatusCode.OK, (await InviteAsync("anna", group, person)).Status);
            Assert.Equal([person], await InvitedAsync("anna", group));
            Assert.Single((await CallAsync(person, HttpMethod.Get, MyInvites)).Ids);
        }

        // Arrives after an event about the decline, if there were one.
        await RenameAsync("anna", silentGroup, "Book club");
        await WaitAsync(() => !anna.Groups.IsEmpty);
        Assert.Equal(["GroupUpdated"], anna.Groups.Select(item => item.Name));
    }

    /// <summary>Every answer that Anna can get about a group, with the number of queries, and without the IDs.</summary>
    private async Task<List<string>> ReadEverythingAsync(string group, string person, bool isOpen = true)
    {
        var answers = new List<string>();
        await AddAsync(() => SentAsync("anna", group));
        await AddAsync(() => MembersAsync("anna", group));
        await AddAsync(() => CallAsync("anna", HttpMethod.Get, $"/v1/conversations/{group}"));
        await AddAsync(() => CallAsync("anna", HttpMethod.Get, $"/v1/conversations/{group}/messages"));
        await AddAsync(() => CallAsync("anna", HttpMethod.Get, "/v1/me/counters"));
        await AddAsync(() => RemoveAsync("anna", group, person));
        var invite = await InviteIdAsync(person, group);
        await AddAsync(() => AnswerAsync("anna", invite, "accept"));
        if (isOpen)
        {
            await AddAsync(() => InviteAsync("anna", group, person));
            await AddAsync(() => InviteAsync("anna", group, person, "carl"));
            await AddAsync(() => InviteAsync("anna", group, "carl"));
        }

        return answers;

        async Task AddAsync(Func<Task<Answer>> call)
        {
            Api.Logs.Clear();
            var answer = (await call()).ToString();
            var queries = CountQueries();
            answer = answer.Replace(group, "group", StringComparison.Ordinal).Replace(await InviteIdAsync(person, group), "invite", StringComparison.Ordinal).Replace(person, "person", StringComparison.Ordinal);
            answers.Add($"{queries} {MessageId.Replace(answer, "message")}");
        }
    }
}
