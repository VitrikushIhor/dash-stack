using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.Application.Profiles;

public interface IProfileRepository
{
    Task<StoredProfile?> FindMineAsync(string userId, CancellationToken cancellationToken);

    /// <summary>Creates or replaces the whole profile at once. Parallel saves of one person follow one another.</summary>
    Task SaveAsync(Profile profile, DateTimeOffset activeAt, CancellationToken cancellationToken);

    /// <summary>Moves the last activity forward, never back.</summary>
    Task RecordActivityAsync(string userId, DateTimeOffset activeAt, CancellationToken cancellationToken);
}

public sealed record StoredProfile(MyProfile Profile, DateTimeOffset LastActiveAt);
