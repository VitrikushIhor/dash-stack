using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Application.Partners;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Partners;
using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.UnitTests;

public sealed class PartnerHandlerTests
{
    private static readonly DateTimeOffset Now = new(2027, 1, 1, 12, 0, 0, TimeSpan.Zero);
    private static readonly CurrentUser User = new("user-1", "session-1", PlatformRole: null);
    private static readonly MyProfile Mine =
        new("Olena", null, null, null, ["uk", "pl"], "en", CefrLevel.B1, [], IsDiscoverable: true, ShowsPresence: true);

    private readonly FakeProfiles _profiles = new() { Stored = new StoredProfile(Mine, Now) };
    private readonly FakePartners _partners = new();
    private readonly FakeCursors _cursors = new();

    [Theory]
    [InlineData(0, 0, false)]
    [InlineData(20, 20, false)]
    [InlineData(21, 20, true)]
    public async Task Page_has_20_people_and_a_cursor_only_when_there_are_more(int found, int onPage, bool hasNext)
    {
        _partners.Found = [.. Enumerable.Range(1, found).Select(number => Person($"user-{number}"))];

        var page = (await SearchAsync()).Value!;

        Assert.Equal(_partners.Found.Take(onPage).Select(ranked => ranked.Partner.Profile.UserId), page.Items.Select(item => item.Profile.UserId));
        Assert.Equal(hasNext ? "user-1:user-20" : null, page.NextCursor);
    }

    [Fact]
    public async Task Cursor_continues_after_its_position()
    {
        var position = new PartnerPosition(3, Now, "user-20");
        _cursors.Known["next"] = new PartnerCursor(new PartnerFilter(Speakers.Native, "en", null, null), position);

        await SearchAsync(cursor: ["next"]);

        Assert.Equal(position, _partners.Search?.After);
    }

    [Theory]
    [InlineData("unknown", "en")]
    [InlineData("next", "de")]
    public async Task Cursor_of_another_search_is_an_error(string cursor, string language)
    {
        _cursors.Known["next"] = new PartnerCursor(new PartnerFilter(Speakers.Native, "en", null, null), new PartnerPosition(0, Now, "user-20"));

        var result = await SearchAsync(language, cursor);

        Assert.Equal([new FieldError("Cursor", FieldErrorReason.NotSupported)], result.Failure?.Fields);
        Assert.Null(_partners.Search);
        Assert.Empty(_profiles.Activity);
    }

    [Fact]
    public async Task Wrong_filters_and_a_wrong_cursor_are_named_together()
    {
        var result = await SearchAsync("xx", "unknown");

        Assert.Equal(ErrorCode.ValidationFailed, result.Failure?.Code);
        Assert.Equal(
            [new FieldError("Language", FieldErrorReason.NotSupported), new FieldError("Cursor", FieldErrorReason.NotSupported)],
            result.Failure?.Fields);
    }

    [Fact]
    public async Task Repeated_cursor_is_an_error()
    {
        var result = await SearchAsync("en", "next", "next");

        Assert.Equal([new FieldError("Cursor", FieldErrorReason.TooMany)], result.Failure?.Fields);
    }

    [Fact]
    public async Task Person_without_a_profile_cannot_search_or_open_others()
    {
        _profiles.Stored = null;
        _partners.Found = [Person("user-2")];

        Assert.Equal(ErrorCode.ProfileRequired, (await SearchAsync()).Failure?.Code);
        Assert.Equal(ErrorCode.ProfileRequired, (await GetAsync("user-2")).Failure?.Code);
        Assert.Empty(_profiles.Activity);
    }

    [Theory]
    [InlineData(59, false)]
    [InlineData(60, true)]
    public async Task Searching_records_activity_at_most_once_an_hour(int minutesSinceActivity, bool isRecorded)
    {
        _profiles.Stored = new StoredProfile(Mine, Now.AddMinutes(-minutesSinceActivity));

        await SearchAsync();

        Assert.Equal(isRecorded ? [("user-1", Now)] : [], _profiles.Activity);
    }

    [Theory]
    [InlineData("en", "pl", true)]
    [InlineData("en", "de", false)]
    [InlineData("de", "uk", false)]
    public async Task Mutual_match_speaks_what_I_learn_and_learns_what_I_speak(string speaks, string learns, bool isMutualMatch)
    {
        _partners.Found = [Person("user-2", speaks, learns)];

        Assert.Equal(isMutualMatch, (await GetAsync("user-2")).Value?.IsMutualMatch);
        Assert.Equal(isMutualMatch, Assert.Single((await SearchAsync()).Value!.Items).IsMutualMatch);
    }

    [Fact]
    public async Task Unknown_person_is_not_found()
    {
        Assert.Equal(ErrorCode.NotFound, (await GetAsync("user-2")).Failure?.Code);
    }

    private static RankedPartner Person(string userId, string speaks = "en", string learns = "uk") => new(
        new StoredPartner(new PublicProfile(userId, "Emma", null, null, ["fr", speaks], learns, CefrLevel.A2, []), Now.AddDays(-1)),
        Rank: 0);

    private Task<Result<PartnerPage>> SearchAsync(string language = "en", params string[] cursor) =>
        new SearchPartnersHandler(_profiles, _partners, _cursors, new FixedTime(Now)).HandleAsync(
            User,
            new SearchPartnersQuery(new PartnerFilterDraft { Language = [language] }, cursor),
            TestContext.Current.CancellationToken);

    private Task<Result<Partner>> GetAsync(string userId) =>
        new GetPartnerHandler(_profiles, _partners, new FixedTime(Now)).HandleAsync(User, userId, TestContext.Current.CancellationToken);

    private sealed class FakePartners : IPartnerRepository
    {
        public IReadOnlyList<RankedPartner> Found { get; set; } = [];

        public PartnerSearch? Search { get; private set; }

        public Task<IReadOnlyList<RankedPartner>> SearchAsync(PartnerSearch search, CancellationToken cancellationToken)
        {
            Search = search;
            return Task.FromResult<IReadOnlyList<RankedPartner>>([.. Found.Take(search.Limit)]);
        }

        public Task<StoredPartner?> FindAsync(string myId, string partnerId, CancellationToken cancellationToken) =>
            Task.FromResult(Found.SingleOrDefault(ranked => ranked.Partner.Profile.UserId == partnerId)?.Partner);
    }

    private sealed class FakeCursors : IPartnerCursors
    {
        public Dictionary<string, PartnerCursor> Known { get; } = [];

        public string Write(string userId, PartnerCursor cursor) => $"{userId}:{cursor.Position.UserId}";

        public PartnerCursor? Read(string userId, string text) => Known.GetValueOrDefault(text);
    }
}
