using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Domain.Profiles;
using Microsoft.EntityFrameworkCore;

namespace DashStack.SocialChat.Infrastructure.Persistence.Profiles;

internal sealed class ProfileRepository(SocialChatDbContext database) : IProfileRepository
{
    // One query, so a parallel save cannot give the languages of one version and the interests of another.
    public Task<StoredProfile?> FindMineAsync(string userId, CancellationToken cancellationToken) =>
        database.Profiles
            .AsNoTracking()
            .AsSingleQuery()
            .Where(profile => profile.UserId == userId)
            .Select(profile => new StoredProfile(
                new MyProfile(
                    profile.DisplayName,
                    profile.AvatarKey,
                    profile.About,
                    profile.TimeZone,
                    profile.Languages
                        .Where(language => language.Kind == LanguageKind.Native)
                        .OrderBy(language => language.Position)
                        .Select(language => language.Language)
                        .ToList(),
                    profile.Languages.Single(language => language.Kind == LanguageKind.Learning).Language,
                    profile.Languages.Single(language => language.Kind == LanguageKind.Learning).Level!.Value,
                    profile.Interests
                        .OrderBy(interest => interest.Position)
                        .Select(interest => interest.Interest)
                        .ToList(),
                    profile.IsDiscoverable,
                    profile.ShowsPresence),
                profile.LastActiveAt))
            .SingleOrDefaultAsync(cancellationToken);

    public async Task SaveAsync(Profile profile, DateTimeOffset activeAt, CancellationToken cancellationToken)
    {
        await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);

        // Goes first: it locks the row until the commit, also when two requests create the profile at the same time.
        await database.Database.ExecuteSqlAsync(
            $"""
            INSERT INTO profiles (user_id, display_name, avatar_key, about, time_zone, is_discoverable, shows_presence, last_active_at)
            VALUES ({profile.UserId}, {profile.DisplayName}, {profile.AvatarKey}, {profile.About}, {profile.TimeZone},
                {profile.IsDiscoverable}, {profile.ShowsPresence}, {activeAt})
            ON CONFLICT (user_id) DO UPDATE SET
                display_name = excluded.display_name,
                avatar_key = excluded.avatar_key,
                about = excluded.about,
                time_zone = excluded.time_zone,
                is_discoverable = excluded.is_discoverable,
                shows_presence = excluded.shows_presence,
                last_active_at = greatest(profiles.last_active_at, excluded.last_active_at)
            """,
            cancellationToken);

        await database.ProfileLanguages.Where(language => language.UserId == profile.UserId).ExecuteDeleteAsync(cancellationToken);
        await database.ProfileInterests.Where(interest => interest.UserId == profile.UserId).ExecuteDeleteAsync(cancellationToken);
        database.ProfileLanguages.AddRange(LanguageRows(profile));
        database.ProfileInterests.AddRange(InterestRows(profile));
        await database.SaveChangesAsync(cancellationToken);

        await transaction.CommitAsync(cancellationToken);
    }

    public Task RecordActivityAsync(string userId, DateTimeOffset activeAt, CancellationToken cancellationToken) =>
        database.Profiles
            .Where(profile => profile.UserId == userId && profile.LastActiveAt < activeAt)
            .ExecuteUpdateAsync(update => update.SetProperty(profile => profile.LastActiveAt, activeAt), cancellationToken);

    private static IEnumerable<ProfileLanguageRow> LanguageRows(Profile profile) =>
    [
        .. profile.NativeLanguages.Select((language, index) => new ProfileLanguageRow
        {
            UserId = profile.UserId,
            Language = language,
            Kind = LanguageKind.Native,
            Position = index + 1,
        }),
        new ProfileLanguageRow
        {
            UserId = profile.UserId,
            Language = profile.LearningLanguage,
            Kind = LanguageKind.Learning,
            Position = 1,
            Level = profile.LearningLevel,
        },
    ];

    private static IEnumerable<ProfileInterestRow> InterestRows(Profile profile) =>
        profile.Interests.Select((interest, index) => new ProfileInterestRow
        {
            UserId = profile.UserId,
            Interest = interest,
            Position = index + 1,
        });
}
