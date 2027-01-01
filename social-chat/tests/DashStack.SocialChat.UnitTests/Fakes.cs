using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.UnitTests;

internal sealed class FixedTime(DateTimeOffset now) : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => now;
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
