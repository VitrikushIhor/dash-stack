using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Domain.Partners;

namespace DashStack.SocialChat.Application.Partners;

/// <summary>Profiles of other people.</summary>
public interface IPartnerRepository
{
    /// <summary>
    /// The next partners after a position, in the order of <see cref="PartnerPosition"/>. Never returns me, a hidden profile
    /// or a person I already have a one to one chat with.
    /// </summary>
    Task<IReadOnlyList<RankedPartner>> SearchAsync(PartnerSearch search, CancellationToken cancellationToken);

    /// <summary>
    /// A person whom I may see: not hidden, or we have a one to one chat, or one of us sent the other a request after a
    /// moment. The state of the request does not matter: otherwise a hidden person who declines would disappear for the
    /// sender. It is one query, so the time of the answer does not tell a hidden person from an unknown one.
    /// </summary>
    Task<StoredPartner?> FindVisibleAsync(string myId, string partnerId, DateTimeOffset requestsAfter, CancellationToken cancellationToken);

    /// <summary>Also returns hidden profiles. A person without a profile is missing in the result.</summary>
    Task<IReadOnlyList<StoredPartner>> FindManyAsync(IReadOnlyCollection<string> userIds, CancellationToken cancellationToken);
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
