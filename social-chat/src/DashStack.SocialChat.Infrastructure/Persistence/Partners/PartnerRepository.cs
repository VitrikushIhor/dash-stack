using DashStack.SocialChat.Application.Partners;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Partners;
using DashStack.SocialChat.Domain.Profiles;
using DashStack.SocialChat.Infrastructure.Persistence.Profiles;
using Microsoft.EntityFrameworkCore;

namespace DashStack.SocialChat.Infrastructure.Persistence.Partners;

internal sealed class PartnerRepository(SocialChatDbContext database) : IPartnerRepository
{
    /// <summary>More than all shared interests together, so a mutual match always comes first.</summary>
    private const int MutualMatchRank = Profile.MaxInterests + 1;

    public async Task<IReadOnlyList<RankedPartner>> SearchAsync(PartnerSearch search, CancellationToken cancellationToken)
    {
        var candidates = Rank(Filter(NewPeople(search.MyId), search.Filter), search.Mine);

        if (search.After is { } after)
        {
            candidates = candidates.Where(candidate =>
                candidate.Rank < after.Rank
                || (candidate.Rank == after.Rank
                    && (candidate.Profile.LastActiveAt < after.LastActiveAt
                        || (candidate.Profile.LastActiveAt == after.LastActiveAt
                            && candidate.Profile.UserId.CompareTo(after.UserId) > 0))));
        }

        var page = candidates
            .OrderByDescending(candidate => candidate.Rank)
            .ThenByDescending(candidate => candidate.Profile.LastActiveAt)
            .ThenBy(candidate => candidate.Profile.UserId)
            .Take(search.Limit);

        return await Read(page).ToListAsync(cancellationToken);
    }

    public async Task<StoredPartner?> FindVisibleAsync(
        string myId,
        string partnerId,
        DateTimeOffset requestsAfter,
        CancellationToken cancellationToken)
    {
        var pair = UserPair.Of(myId, partnerId);
        var people = database.Profiles.Where(profile =>
            profile.UserId == partnerId
            && (profile.IsDiscoverable
                || database.Conversations.Any(chat => chat.UserLowId == pair.LowId && chat.UserHighId == pair.HighId)
                || database.ChatRequests.Any(request =>
                    request.SenderId == myId && request.RecipientId == partnerId && request.CreatedAt > requestsAfter)
                || database.ChatRequests.Any(request =>
                    request.SenderId == partnerId && request.RecipientId == myId && request.CreatedAt > requestsAfter)));

        return (await ReadAsync(people, cancellationToken)).SingleOrDefault();
    }

    public Task<IReadOnlyList<StoredPartner>> FindManyAsync(IReadOnlyCollection<string> userIds, CancellationToken cancellationToken) =>
        ReadAsync(database.Profiles.Where(profile => userIds.Contains(profile.UserId)), cancellationToken);

    private static async Task<IReadOnlyList<StoredPartner>> ReadAsync(IQueryable<ProfileRow> people, CancellationToken cancellationToken)
    {
        var candidates = people.AsNoTracking().Select(profile => new Candidate { Profile = profile, Rank = 0 });
        return [.. (await Read(candidates).ToListAsync(cancellationToken)).Select(ranked => ranked.Partner)];
    }

    // Two conditions without OR, and not NOT IN: only so PostgreSQL knows that few people are left out. With a wrong guess it
    // sorts all profiles before it looks at the language, which takes twice the time.
    private IQueryable<ProfileRow> NewPeople(string myId) =>
        database.Profiles.AsNoTracking().Where(profile =>
            profile.IsDiscoverable
            && profile.UserId != myId
            && !database.Conversations.Any(chat => chat.UserLowId == myId && chat.UserHighId == profile.UserId)
            && !database.Conversations.Any(chat => chat.UserHighId == myId && chat.UserLowId == profile.UserId));

    private static IQueryable<ProfileRow> Filter(IQueryable<ProfileRow> profiles, PartnerFilter filter)
    {
        var (language, level) = (filter.Language, filter.Level);
        profiles = (filter.Speakers, level) switch
        {
            (Speakers.Native, _) => profiles.Where(profile =>
                profile.Languages.Any(row => row.Language == language && row.Kind == LanguageKind.Native)),
            (_, null) => profiles.Where(profile => profile.Languages.Any(row => row.Language == language)),
            _ => profiles.Where(profile =>
                profile.Languages.Any(row => row.Language == language && row.Kind == LanguageKind.Learning && row.Level == level)),
        };

        return filter.Interest is { } interest
            ? profiles.Where(profile => profile.Interests.Any(row => row.Interest == interest))
            : profiles;
    }

    // Joins with the whole lists of matches: with many candidates that is much faster than a subquery for each of them.
    private IQueryable<Candidate> Rank(IQueryable<ProfileRow> profiles, MyProfile mine)
    {
        var (myLearning, myNative, myInterests) = (mine.LearningLanguage, mine.NativeLanguages, mine.Interests);

        var mutualMatches =
            from speaks in database.ProfileLanguages
            join learns in database.ProfileLanguages on speaks.UserId equals learns.UserId
            where speaks.Language == myLearning && speaks.Kind == LanguageKind.Native
                && myNative.Contains(learns.Language) && learns.Kind == LanguageKind.Learning
            select speaks;
        var sharedInterests = database.ProfileInterests
            .Where(row => myInterests.Contains(row.Interest))
            .GroupBy(row => row.UserId)
            .Select(rows => new { UserId = rows.Key, Count = rows.Count() });

        return
            from profile in profiles
            join mutualMatch in mutualMatches on profile.UserId equals mutualMatch.UserId into mutual
            from mutualMatch in mutual.DefaultIfEmpty()
            join sharedInterest in sharedInterests on profile.UserId equals sharedInterest.UserId into shared
            from sharedInterest in shared.DefaultIfEmpty()
            select new Candidate
            {
                Profile = profile,
                Rank = (mutualMatch != null ? MutualMatchRank : 0) + ((int?)sharedInterest.Count ?? 0),
            };
    }

    // One query, so a parallel save cannot give the languages of one version and the interests of another.
    private static IQueryable<RankedPartner> Read(IQueryable<Candidate> candidates) => candidates
        .AsSingleQuery()
        .Select(candidate => new RankedPartner(
            new StoredPartner(
                new PublicProfile(
                    candidate.Profile.UserId,
                    candidate.Profile.DisplayName,
                    candidate.Profile.AvatarKey,
                    candidate.Profile.About,
                    candidate.Profile.Languages
                        .Where(language => language.Kind == LanguageKind.Native)
                        .OrderBy(language => language.Position)
                        .Select(language => language.Language)
                        .ToList(),
                    candidate.Profile.Languages.Single(language => language.Kind == LanguageKind.Learning).Language,
                    candidate.Profile.Languages.Single(language => language.Kind == LanguageKind.Learning).Level!.Value,
                    candidate.Profile.Interests
                        .OrderBy(interest => interest.Position)
                        .Select(interest => interest.Interest)
                        .ToList()),
                candidate.Profile.LastActiveAt),
            candidate.Rank));

    private sealed class Candidate
    {
        public required ProfileRow Profile { get; init; }

        public required int Rank { get; init; }
    }
}
