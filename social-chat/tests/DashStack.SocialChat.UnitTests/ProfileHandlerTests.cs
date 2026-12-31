using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.UnitTests;

public sealed class ProfileHandlerTests
{
    private static readonly DateTimeOffset Now = new(2027, 1, 1, 12, 0, 0, TimeSpan.Zero);
    private static readonly CurrentUser User = new("user-1", "session-1", PlatformRole: null);
    private static readonly MyProfile Mine =
        new("Olena", null, null, null, ["uk"], "en", CefrLevel.B1, [], IsDiscoverable: true, ShowsPresence: true);

    private readonly FakeProfiles _profiles = new();

    [Fact]
    public async Task Reading_without_a_profile_says_that_one_is_required()
    {
        var result = await GetAsync();

        Assert.Equal(ErrorCode.ProfileRequired, result.Failure?.Code);
        Assert.Empty(_profiles.Activity);
    }

    [Theory]
    [InlineData(59, false)]
    [InlineData(60, true)]
    public async Task Reading_records_activity_at_most_once_an_hour(int minutesSinceActivity, bool isRecorded)
    {
        _profiles.Stored = new StoredProfile(Mine, Now.AddMinutes(-minutesSinceActivity));

        var result = await GetAsync();

        Assert.Equal(Mine, result.Value);
        Assert.Equal(isRecorded ? [("user-1", Now)] : [], _profiles.Activity);
    }

    [Fact]
    public async Task Saving_stores_the_profile_of_the_caller_and_counts_as_activity()
    {
        var draft = new ProfileDraft
        {
            DisplayName = " Olena ",
            NativeLanguages = ["uk"],
            LearningLanguage = "en",
            LearningLevel = "B1",
            IsDiscoverable = false,
            ShowsPresence = true,
        };

        var result = await SaveAsync(draft);

        var (saved, activeAt) = Assert.Single(_profiles.Saved);
        Assert.Equal("user-1", saved.UserId);
        Assert.Equal(Now, activeAt);
        Assert.Equal("Olena", result.Value?.DisplayName);
        Assert.False(result.Value?.IsDiscoverable);
    }

    [Fact]
    public async Task Wrong_profile_is_not_saved()
    {
        var result = await SaveAsync(new ProfileDraft());

        Assert.Equal(ErrorCode.ValidationFailed, result.Failure?.Code);
        Assert.Empty(_profiles.Saved);
    }

    private Task<Result<MyProfile>> GetAsync() =>
        new GetMyProfileHandler(_profiles, new FixedTime()).HandleAsync(User, TestContext.Current.CancellationToken);

    private Task<Result<MyProfile>> SaveAsync(ProfileDraft draft) =>
        new SaveMyProfileHandler(_profiles, new FixedTime()).HandleAsync(User, draft, TestContext.Current.CancellationToken);

    private sealed class FixedTime : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class FakeProfiles : IProfileRepository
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
}
