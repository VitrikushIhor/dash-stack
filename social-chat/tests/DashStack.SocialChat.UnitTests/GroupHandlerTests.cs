using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Application.Groups;
using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Groups;
using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.UnitTests;

/// <summary>Nobody may learn about a change that can still be undone.</summary>
public sealed class GroupHandlerTests
{
    private static readonly DateTimeOffset Now = new(2027, 1, 2, 10, 0, 0, TimeSpan.Zero);
    private static readonly FixedTime Time = new(Now);
    private static readonly GroupLimits Limits = new(PeoplePerGroup: 50, GroupsPerDay: 5, InvitesPerDay: 30);

    private readonly FakeGroups _groups = new();

    [Fact]
    public async Task Creating_tells_people_after_the_commit()
    {
        var mine = new MyProfile("Anna", null, null, null, ["uk"], "en", CefrLevel.B1, [], IsDiscoverable: true, ShowsPresence: true);
        var profiles = new FakeProfiles { Stored = new StoredProfile(mine, Now) };

        await new CreateGroupHandler(profiles, _groups, _groups, _groups, _groups, Limits, Time)
            .HandleAsync(User("anna"), new CreateGroupCommand("Film club", ["ben"]), TestContext.Current.CancellationToken);

        Assert.Equal(["add group", "add invites", "commit", "end", "tell InviteReceived", "tell CREATED"], _groups.Steps);
    }

    [Fact]
    public async Task Joining_tells_people_after_the_commit()
    {
        await new AcceptInviteHandler(_groups, _groups, _groups, Limits, Time)
            .HandleAsync(User("ben"), _groups.Invite.Id, TestContext.Current.CancellationToken);

        Assert.Equal(["save", "commit", "end", "tell MembershipChanged", "tell JOINED"], _groups.Steps);
    }

    [Fact]
    public async Task Renaming_tells_people_after_the_commit()
    {
        await new RenameGroupHandler(_groups, _groups, _groups, Time)
            .HandleAsync(User("anna"), _groups.Group.Id, "Book club", TestContext.Current.CancellationToken);

        Assert.Equal(["save", "commit", "end", "tell GroupUpdated", "tell RENAMED"], _groups.Steps);
    }

    [Fact]
    public async Task Leaving_tells_people_after_the_commit()
    {
        _groups.Group = _groups.Group with { Members = [.. _groups.Group.Members, new GroupMember("carl", MemberRole.Member, JoinedSeq: 1, Now)] };

        await new RemoveMemberHandler(_groups, _groups, _groups, Time)
            .HandleAsync(User("carl"), _groups.Group.Id, "carl", TestContext.Current.CancellationToken);

        Assert.Equal(["save", "commit", "end", "tell MembershipChanged", "tell LEFT"], _groups.Steps);
    }

    private static CurrentUser User(string id) => new(id, "session-1", PlatformRole: null);

    /// <summary>Anna's group, where Ben is invited. Writes down the order of the changes, the commit and the events.</summary>
    private sealed class FakeGroups : IGroupRepository, IGroupReader, IGroupEvents, IMessageEvents
    {
        public FakeGroups() => Invite = GroupInvite.Create(Group.Id, "anna", "ben", Now);

        public Group Group { get; set; } = new(
            Guid.CreateVersion7(Now), "Film club", LastSeq: 1, LastMessageAt: Now, [new GroupMember("anna", MemberRole.Owner, JoinedSeq: 0, Now)]);

        public GroupInvite Invite { get; }

        public List<string> Steps { get; } = [];

        public Task<IGroupTransaction> BeginAsync(CancellationToken cancellationToken) => Task.FromResult<IGroupTransaction>(new FakeTransaction(Steps));

        public Task<IGroupTransaction> BeginCountingAsync(string userId, CancellationToken cancellationToken) => BeginAsync(cancellationToken);

        public Task<Group?> LockGroupAsync(Guid groupId, string userId, CancellationToken cancellationToken) => Task.FromResult<Group?>(Group);

        public Task<GroupInvite?> FindInviteAsync(Guid id, CancellationToken cancellationToken) => Task.FromResult<GroupInvite?>(Invite);

        public Task<int> CountPartnersAsync(string userId, IReadOnlyCollection<string> otherIds, CancellationToken cancellationToken) =>
            Task.FromResult(otherIds.Count);

        public Task<DateTimeOffset?> FindActionTimeAsync(string userId, GroupAction action, int number, CancellationToken cancellationToken) =>
            Task.FromResult<DateTimeOffset?>(null);

        public Task<IReadOnlyDictionary<string, GroupPerson>> FindPeopleAsync(IReadOnlyCollection<string> userIds, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyDictionary<string, GroupPerson>>(userIds.ToDictionary(id => id, id => new GroupPerson(id, id, null, ["uk"])));

        public Task AddGroupAsync(Group group, CancellationToken cancellationToken) => StepAsync("add group");

        public Task AddInvitesAsync(IReadOnlyList<GroupInvite> invites, CancellationToken cancellationToken) => StepAsync("add invites");

        public Task UpdateInviteAsync(GroupInvite invite, CancellationToken cancellationToken) => Task.CompletedTask;

        public Task SaveAsync(Group before, Group after, CancellationToken cancellationToken) => StepAsync("save");

        public void InviteReceived(string inviteeId, GroupInviteView invite) => Steps.Add("tell InviteReceived");

        public void GroupUpdated(IReadOnlyList<string> memberIds, GroupUpdate update) => Steps.Add("tell GroupUpdated");

        public void MembershipChanged(IReadOnlyList<string> userIds, MembershipChange change) => Steps.Add("tell MembershipChanged");

        public void MessageCreated(IReadOnlyList<string> memberIds, MessageView message) =>
            Steps.Add($"tell {message.Event?.ToString().ToUpperInvariant()}");

        public Task<IReadOnlyList<string>> ListInvitedAsync(Guid groupId, DateTimeOffset now, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<ILookup<Guid, StoredMember>> ListMembersAsync(IReadOnlyCollection<Guid> groupIds, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<IReadOnlyList<GroupInvite>> ListSentInvitesAsync(Guid groupId, DateTimeOffset now, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<IReadOnlyList<ReceivedInvite>> ListReceivedInvitesAsync(InviteSearch search, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<int> CountReceivedInvitesAsync(string userId, DateTimeOffset now, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public void ReadUpdated(IReadOnlyList<string> userIds, ReadUpdate update) => throw new NotSupportedException();

        public void ReadCountsUpdated(string authorId, ReadCountsUpdate update) => throw new NotSupportedException();

        public void ReadCountsFailed(Guid conversationId, string errorType) => throw new NotSupportedException();

        private Task StepAsync(string step)
        {
            Steps.Add(step);
            return Task.CompletedTask;
        }
    }

    private sealed class FakeTransaction(List<string> steps) : IGroupTransaction
    {
        public Task CommitAsync(CancellationToken cancellationToken)
        {
            steps.Add("commit");
            return Task.CompletedTask;
        }

        public ValueTask DisposeAsync()
        {
            steps.Add("end");
            return ValueTask.CompletedTask;
        }
    }
}
