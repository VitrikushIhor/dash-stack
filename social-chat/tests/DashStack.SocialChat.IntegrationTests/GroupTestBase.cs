using System.Globalization;
using System.Net;
using System.Text.Json.Nodes;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>Has the steps that tests about groups share.</summary>
public abstract class GroupTestBase(PostgresServer server, CoreApi coreApi) : ChatTestBase(server, coreApi)
{
    protected const string Groups = "/v1/groups";
    protected const string MyInvites = "/v1/group-invites";
    protected const string Title = "Film club";

    /// <summary>Without the limit of a minute, because a test does in a second what a person does in an hour.</summary>
    private protected override Dictionary<string, string>? Settings => new()
    {
        ["Limits:GroupChangesPerMinute"] = "100000",
        ["Limits:MessagesPerTenSeconds"] = "100000",
    };

    /// <summary>Saves the people and a one to one chat of the first one with each of the others.</summary>
    protected async Task SaveFriendsAsync(string userId, params string[] friendIds)
    {
        await SavePeopleAsync([userId, .. friendIds]);
        await StoreChatsAsync(userId, friendIds);
    }

    protected Task<object?> StoreChatsAsync(string userId, params string[] friendIds) => ExecuteAsync(
        $"""
        WITH chats AS (
            INSERT INTO conversations (id, kind, user_low_id, user_high_id, last_seq, created_at)
            SELECT gen_random_uuid(), 'DIRECT', least('{userId}' COLLATE "C", id), greatest('{userId}' COLLATE "C", id), 0, now()
            FROM unnest({ArrayOf(friendIds)}) AS id
            RETURNING id, user_low_id, user_high_id
        )
        INSERT INTO conversation_members (conversation_id, user_id, kind, role, joined_seq, last_read_seq)
        SELECT id, unnest(ARRAY[user_low_id, user_high_id]), 'DIRECT', 'MEMBER', 0, 0 FROM chats
        """);

    protected static JsonObject CreateBody(string? title, params string[] inviteeIds) =>
        new() { ["title"] = title, ["inviteeIds"] = new JsonArray([.. inviteeIds.Select(id => (JsonNode)id)]) };

    protected Task<Answer> TryCreateAsync(string ownerId, string? title, params string[] inviteeIds) =>
        CallAsync(ownerId, HttpMethod.Post, Groups, CreateBody(title, inviteeIds));

    /// <summary>Creates a group, which must work, and returns its ID.</summary>
    protected async Task<string> CreateAsync(string ownerId, params string[] inviteeIds)
    {
        var answer = await TryCreateAsync(ownerId, Title, inviteeIds);
        Assert.True(answer.Status == HttpStatusCode.Created, answer.ToString());
        return answer.Text("conversationId")!;
    }

    /// <summary>A group where all of these people have accepted, in this order. They must be friends of the owner.</summary>
    protected async Task<string> CreateWithAsync(string ownerId, params string[] memberIds)
    {
        var group = await CreateAsync(ownerId, memberIds);
        foreach (var memberId in memberIds)
        {
            await JoinAsync(memberId, group);
        }

        return group;
    }

    protected Task<Answer> InviteAsync(string ownerId, string group, params string[] inviteeIds) =>
        CallAsync(ownerId, HttpMethod.Post, $"{Groups}/{group}/invites", new JsonObject { ["inviteeIds"] = CreateBody(null, inviteeIds)["inviteeIds"]!.DeepClone() });

    protected async Task<string> InviteIdAsync(string inviteeId, string group) =>
        (await ExecuteAsync($"SELECT id FROM group_invites WHERE conversation_id = '{group}' AND invitee_id = '{inviteeId}' ORDER BY created_at DESC, id DESC LIMIT 1"))!.ToString()!;

    protected Task<Answer> AnswerAsync(string userId, string invite, string answer) => CallAsync(userId, HttpMethod.Post, $"{MyInvites}/{invite}/{answer}");

    protected async Task JoinAsync(string userId, string group)
    {
        var answer = await AnswerAsync(userId, await InviteIdAsync(userId, group), "accept");
        Assert.True(answer.Status == HttpStatusCode.OK, answer.ToString());
        Assert.Equal(group, answer.Text("conversationId"));
    }

    protected Task<Answer> RemoveAsync(string actorId, string group, string memberId) =>
        CallAsync(actorId, HttpMethod.Delete, $"{Groups}/{group}/members/{memberId}");

    protected async Task LeaveAsync(string userId, string group) =>
        Assert.Equal(HttpStatusCode.NoContent, (await RemoveAsync(userId, group, userId)).Status);

    protected Task<Answer> RenameAsync(string userId, string group, string? title) =>
        CallAsync(userId, HttpMethod.Patch, $"{Groups}/{group}", new JsonObject { ["title"] = title });

    protected Task<Answer> MembersAsync(string userId, string group) => CallAsync(userId, HttpMethod.Get, $"{Groups}/{group}/members");

    protected Task<Answer> SentAsync(string userId, string group) => CallAsync(userId, HttpMethod.Get, $"{Groups}/{group}/invites");

    /// <summary>People and roles in the order of the answer, such as "anna OWNER, ben MEMBER".</summary>
    protected async Task<string> DescribeMembersAsync(string userId, string group) =>
        string.Join(", ", (await MembersAsync(userId, group)).Body!["items"]!.AsArray().Select(member => $"{member!["userId"]} {member["role"]}"));

    protected async Task<List<string>> InvitedAsync(string ownerId, string group)
    {
        var answer = await SentAsync(ownerId, group);
        Assert.True(answer.Status == HttpStatusCode.OK, answer.ToString());
        return [.. answer.Body!["items"]!.AsArray().Select(invite => (string)invite!["person"]!["userId"]!)];
    }

    /// <summary>A text, or what a SYSTEM message says, such as "REMOVED anna ben" or "RENAMED anna Book club".</summary>
    protected static string Describe(JsonNode? message) => (string?)message!["kind"] == "TEXT"
        ? (string)message["body"]!
        : string.Join(' ', new[] { message["event"], message["senderId"], message["subjectId"], message["body"] }.Select(part => (string?)part).OfType<string>());

    protected async Task<JsonNode> HistoryAsync(string userId, string group, string query = "")
    {
        var answer = await CallAsync(userId, HttpMethod.Get, $"/v1/conversations/{group}/messages?{query}");
        Assert.True(answer.Status == HttpStatusCode.OK, answer.ToString());
        return answer.Body!;
    }

    protected async Task<List<string>> DescribeHistoryAsync(string userId, string group, string query = "") =>
        [.. (await HistoryAsync(userId, group, query))["items"]!.AsArray().Select(Describe)];

    /// <summary>Lets time pass for every invite and everything that the limits of a day count.</summary>
    protected async Task PassInvitesAsync(TimeSpan time)
    {
        var interval = string.Create(CultureInfo.InvariantCulture, $"interval '{time.TotalSeconds} seconds'");
        await ExecuteAsync($"UPDATE group_invites SET created_at = created_at - {interval}, expires_at = expires_at - {interval}; UPDATE group_actions SET created_at = created_at - {interval}");
    }

    protected static string ArrayOf(IEnumerable<string> values) => $"ARRAY[{string.Join(", ", values.Select(value => $"'{value}'"))}]::text[]";
}
