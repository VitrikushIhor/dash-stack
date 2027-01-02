using System.Text.Json.Nodes;
using Microsoft.AspNetCore.SignalR.Client;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class GroupEventTests(PostgresServer server, CoreApi coreApi)
    : GroupTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    [Fact]
    public async Task Every_tab_of_an_invited_person_gets_the_invite_as_in_the_list()
    {
        await SaveFriendsAsync("anna", "ben", "carl", "dora");
        await using var anna = await OpenTabAsync("anna");
        await using var ben1 = await OpenTabAsync("ben");
        await using var ben2 = await OpenTabAsync("ben");
        await using var carl = await OpenTabAsync("carl");

        var group = await CreateAsync("anna", "ben", "carl");

        await WaitAsync(() => ben1.Groups.Count + ben2.Groups.Count + carl.Groups.Count == 3);
        await AssertLastInviteAsync("ben", ben1);
        await AssertLastInviteAsync("ben", ben2);
        await AssertLastInviteAsync("carl", carl);

        await JoinAsync("ben", group);
        await InviteAsync("anna", group, "carl", "dora");
        await using var dora = await OpenTabAsync("dora");
        await RenameAsync("anna", group, "Book club");
        await WaitAsync(() => ben1.Groups.Any(item => item.Name == "GroupUpdated") && anna.Groups.Any(item => item.Name == "GroupUpdated"));

        Assert.Single(carl.Groups);
        Assert.Empty(dora.Groups);
        Assert.Equal(["GroupMembershipChanged", "GroupUpdated"], anna.Groups.Select(item => item.Name));
    }

    [Fact]
    public async Task Members_learn_who_came_who_went_and_who_owns_the_group()
    {
        await SaveFriendsAsync("anna", "ben", "carl", "dora");
        await SavePeopleAsync("stranger");
        await using var anna = await OpenTabAsync("anna");
        await using var ben = await OpenTabAsync("ben");
        await using var carl = await OpenTabAsync("carl");
        await using var stranger = await OpenTabAsync("stranger");
        var group = await CreateAsync("anna", "ben", "carl");
        await WaitAsync(() => !ben.Groups.IsEmpty && !carl.Groups.IsEmpty);
        ben.Groups.Clear();
        carl.Groups.Clear();
        var expected = new List<string>();

        await JoinAsync("ben", group);
        await AnswerAsync("ben", await InviteIdAsync("ben", group), "accept");
        await ExpectAsync(Change("ben", "JOINED", "anna", 2), anna, ben);
        await JoinAsync("carl", group);
        await ExpectAsync(Change("carl", "JOINED", "anna", 3), anna, ben, carl);
        await RenameAsync("anna", group, " Book club ");
        await RenameAsync("anna", group, "Book club");
        await ExpectAsync(("GroupUpdated", new JsonObject { ["conversationId"] = group, ["title"] = "Book club" }), anna, ben, carl);
        await RemoveAsync("anna", group, "ben");
        await ExpectAsync(Change("ben", "REMOVED", "anna", 2), anna, ben, carl);
        await LeaveAsync("anna", group);
        await ExpectAsync(Change("anna", "LEFT", "carl", 1), anna, carl);
        await LeaveAsync("carl", group);
        await ExpectAsync(Change("carl", "LEFT", null, 0), carl);

        Assert.All([anna, ben, carl, stranger], tab => Assert.Empty(tab.Groups));

        (string, JsonObject) Change(string user, string kind, string? owner, int count) => ("GroupMembershipChanged", new JsonObject
        {
            ["conversationId"] = group,
            ["userId"] = user,
            ["kind"] = kind,
            ["ownerId"] = owner,
            ["memberCount"] = count,
        });

        static async Task ExpectAsync((string Name, JsonObject Data) expected, params ChatTab[] tabs)
        {
            foreach (var tab in tabs)
            {
                (string Name, JsonNode? Data) received = default;
                await WaitAsync(() => tab.Groups.TryDequeue(out received!));
                Assert.Equal(expected.Name, received.Name);
                Assert.True(JsonNode.DeepEquals(expected.Data, received.Data), received.Data!.ToJsonString());
            }
        }
    }

    [Fact]
    public async Task Removed_person_gets_their_own_removal_and_nothing_after_it()
    {
        await SaveFriendsAsync("anna", "ben", "carl");
        var group = await CreateWithAsync("anna", "ben", "carl");
        var direct = (string)(await ExecuteAsync("SELECT id::text FROM conversations WHERE user_low_id = 'anna' AND user_high_id = 'ben'"))!;
        await using var anna = await OpenTabAsync("anna");
        await using var ben = await OpenTabAsync("ben");
        await using var carl = await OpenTabAsync("carl");
        await anna.WriteAsync(group, "Welcome");
        await WaitAsync(() => !ben.Received.IsEmpty);

        await RemoveAsync("anna", group, "ben");
        await anna.WriteAsync(group, "Only for members");
        await RenameAsync("anna", group, "Book club");
        await RemoveAsync("anna", group, "carl");
        // In the chat of the two people, so Ben gets it after everything above.
        await anna.WriteAsync(direct, "Sorry");
        await WaitAsync(() => ben.Received.Any(message => (string?)message["body"] == "Sorry"));

        Assert.Equal(["Welcome", "Sorry"], ben.Received.Select(Describe));
        Assert.Equal(["REMOVED"], ben.Groups.Select(item => (string?)item.Data["kind"]));
        await WaitAsync(() => carl.Groups.Count == 3 && carl.Received.Count == 4);
        Assert.Equal(["Welcome", "REMOVED anna ben", "Only for members", "RENAMED anna Book club"], carl.Received.Select(Describe));
        Assert.Equal(HubConnectionState.Connected, ben.Connection.State);
    }

    [Fact]
    public async Task Event_is_not_sent_for_a_change_that_failed()
    {
        await SaveFriendsAsync("anna", "ben");
        await SavePeopleAsync("stranger");
        var group = await CreateWithAsync("anna", "ben");
        await using var ben = await OpenTabAsync("ben");
        await using var stranger = await OpenTabAsync("stranger");

        await TryCreateAsync("anna", Title, "ben", "stranger");
        await InviteAsync("anna", group, "stranger");
        await RenameAsync("ben", group, "Mine now");
        await RemoveAsync("anna", group, "stranger");
        await LeaveAsync("anna", group);
        await WaitAsync(() => !ben.Groups.IsEmpty);

        Assert.Equal(["LEFT"], ben.Groups.Select(item => (string?)item.Data["kind"]));
        Assert.Empty(stranger.Groups);
    }

    private async Task AssertLastInviteAsync(string userId, ChatTab tab)
    {
        var (name, data) = Assert.Single(tab.Groups);
        var listed = (await CallAsync(userId, HttpMethod.Get, MyInvites)).Body!["items"]![0];
        Assert.Equal("GroupInviteReceived", name);
        Assert.True(JsonNode.DeepEquals(listed, data), data.ToJsonString());
    }
}
