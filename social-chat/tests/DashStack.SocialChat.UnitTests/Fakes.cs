using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Application.Partners;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Application.Requests;
using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Profiles;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.UnitTests;

internal sealed class FixedTime(DateTimeOffset now) : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => now;
}

/// <summary>Stands still until a test moves it.</summary>
internal sealed class MovingTime(DateTimeOffset start) : TimeProvider
{
    private DateTimeOffset _now = start;

    public override long TimestampFrequency => TimeSpan.TicksPerSecond;

    public override DateTimeOffset GetUtcNow() => _now;

    public override long GetTimestamp() => _now.Ticks;

    public void Advance(TimeSpan time) => _now += time;
}

internal sealed class FakeProfiles : IProfileRepository
{
    public StoredProfile? Stored { get; set; }

    public List<(Profile Profile, DateTimeOffset ActiveAt)> Saved { get; } = [];

    public List<(string UserId, DateTimeOffset ActiveAt)> Activity { get; } = [];

    public Task<StoredProfile?> FindMineAsync(string userId, CancellationToken cancellationToken) => Task.FromResult(Stored);

    public Task SaveAsync(Profile profile, DateTimeOffset activeAt, CancellationToken cancellationToken)
    {
        Saved.Add((profile, activeAt));
        return Task.CompletedTask;
    }

    public Task RecordActivityAsync(string userId, DateTimeOffset activeAt, CancellationToken cancellationToken)
    {
        Activity.Add((userId, activeAt));
        return Task.CompletedTask;
    }
}

internal sealed class FakePartners : IPartnerRepository
{
    public IReadOnlyList<RankedPartner> Found { get; set; } = [];

    public PartnerSearch? Search { get; private set; }

    public Task<IReadOnlyList<RankedPartner>> SearchAsync(PartnerSearch search, CancellationToken cancellationToken)
    {
        Search = search;
        return Task.FromResult<IReadOnlyList<RankedPartner>>([.. Found.Take(search.Limit)]);
    }

    public async Task<StoredPartner?> FindVisibleAsync(
        string myId,
        string partnerId,
        DateTimeOffset requestsAfter,
        CancellationToken cancellationToken) =>
        (await FindManyAsync([partnerId], cancellationToken)).SingleOrDefault();

    public Task<IReadOnlyList<StoredPartner>> FindManyAsync(IReadOnlyCollection<string> userIds, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<StoredPartner>>([.. Found.Select(ranked => ranked.Partner).Where(partner => userIds.Contains(partner.Profile.UserId))]);
}

/// <summary>Keeps every change until the commit, like a transaction.</summary>
internal sealed class FakeRequests : IRequestRepository, IConversationRepository
{
    private List<ChatRequest>? _uncommittedRequests;
    private List<DirectConversation>? _uncommittedChats;

    /// <summary>Changes only with a commit.</summary>
    public List<ChatRequest> Stored { get; private set; } = [];

    public List<DirectConversation> Chats { get; private set; } = [];

    /// <summary>What another person does while this one waits for the lock.</summary>
    public Action<FakeRequests>? WhileWaiting { get; set; }

    public int Locks { get; private set; }

    public List<string> LockedSenders { get; } = [];

    public Task<IPairTransaction> LockPairAsync(UserPair pair, CancellationToken cancellationToken)
    {
        Locks++;
        WhileWaiting?.Invoke(this);
        (_uncommittedRequests, _uncommittedChats) = ([.. Stored], [.. Chats]);
        return Task.FromResult<IPairTransaction>(new Transaction(this));
    }

    public Task<IPairTransaction> LockSenderAndPairAsync(string senderId, UserPair pair, CancellationToken cancellationToken)
    {
        LockedSenders.Add(senderId);
        return LockPairAsync(pair, cancellationToken);
    }

    public Task<DateTimeOffset?> FindSentTimeAsync(string senderId, int number, CancellationToken cancellationToken) =>
        Task.FromResult(Stored.Where(request => request.SenderId == senderId)
            .Select(request => (DateTimeOffset?)request.SentAt)
            .OrderDescending()
            .ElementAtOrDefault(number - 1));

    public Task<ChatRequest?> FindAsync(Guid id, CancellationToken cancellationToken) =>
        Task.FromResult(Stored.SingleOrDefault(request => request.Id == id));

    public Task<IReadOnlyList<ChatRequest>> FindBetweenAsync(
        string myId,
        IReadOnlyCollection<string> otherIds,
        DateTimeOffset sentAfter,
        CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<ChatRequest>>(
        [
            .. Stored.Where(request => request.SentAt > sentAfter
                && request.Involves(myId)
                && (otherIds.Contains(request.SenderId) || otherIds.Contains(request.RecipientId))),
        ]);

    public Task<IReadOnlyList<ChatRequest>> ListOpenAsync(RequestSearch search, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<ChatRequest>>([.. Open(search.UserId, search.Box, search.Now).Take(search.Limit)]);

    public Task<int> CountOpenAsync(string userId, RequestBox box, DateTimeOffset now, CancellationToken cancellationToken) =>
        Task.FromResult(Open(userId, box, now).Count());

    public Task AddAsync(ChatRequest request, CancellationToken cancellationToken)
    {
        _uncommittedRequests!.Add(request);
        return Task.CompletedTask;
    }

    public Task UpdateAsync(ChatRequest request, CancellationToken cancellationToken)
    {
        _uncommittedRequests![_uncommittedRequests.FindIndex(stored => stored.Id == request.Id)] = request;
        return Task.CompletedTask;
    }

    public Task<Guid?> FindDirectAsync(UserPair pair, CancellationToken cancellationToken) =>
        Task.FromResult(Chats.SingleOrDefault(chat => chat.Members == pair)?.Id);

    public Task AddDirectAsync(DirectConversation conversation, CancellationToken cancellationToken)
    {
        _uncommittedChats!.Add(conversation);
        return Task.CompletedTask;
    }

    private IEnumerable<ChatRequest> Open(string userId, RequestBox box, DateTimeOffset now) =>
        Stored.Where(request => request.Involves(userId) && request.BoxOf(userId) == box && request.IsOpenFor(userId, now));

    private sealed class Transaction(FakeRequests requests) : IPairTransaction
    {
        public Task CommitAsync(CancellationToken cancellationToken)
        {
            (requests.Stored, requests.Chats) = (requests._uncommittedRequests!, requests._uncommittedChats!);
            return Task.CompletedTask;
        }

        public ValueTask DisposeAsync() => ValueTask.CompletedTask;
    }
}
