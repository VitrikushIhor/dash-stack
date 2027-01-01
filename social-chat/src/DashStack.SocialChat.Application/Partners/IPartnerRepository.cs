using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Domain.Partners;

namespace DashStack.SocialChat.Application.Partners;

/// <summary>Other people who let others find them. Never returns me or a hidden profile.</summary>
public interface IPartnerRepository
{
    /// <summary>The next partners after a position, in the order of <see cref="PartnerPosition"/>.</summary>
    Task<IReadOnlyList<RankedPartner>> SearchAsync(PartnerSearch search, CancellationToken cancellationToken);

    Task<StoredPartner?> FindAsync(string myId, string partnerId, CancellationToken cancellationToken);
}

/// <summary>
/// Mutual matches and shared interests come from my profile. After is the last partner of the page before, or null for the
/// first page.
/// </summary>
public sealed record PartnerSearch(string MyId, MyProfile Mine, PartnerFilter Filter, PartnerPosition? After, int Limit);

public sealed record RankedPartner(StoredPartner Partner, int Rank)
{
    public PartnerPosition Position => new(Rank, Partner.LastActiveAt, Partner.Profile.UserId);
}

/// <summary>With the exact time of the last visit, which must not leave the service.</summary>
public sealed record StoredPartner(PublicProfile Profile, DateTimeOffset LastActiveAt);

/// <summary>
/// A place in the search result: higher rank first, then later activity, then the smaller ID. Mutual matches have a
/// higher rank than everyone else, and each shared interest adds one.
/// </summary>
public sealed record PartnerPosition(int Rank, DateTimeOffset LastActiveAt, string UserId);
