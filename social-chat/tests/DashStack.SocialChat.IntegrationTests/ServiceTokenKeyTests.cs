using System.Net;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class ServiceTokenKeyTests : IAsyncLifetime
{
    private static readonly TimeSpan ShortInterval = TimeSpan.FromMilliseconds(100);
    private static readonly TimeSpan LongInterval = TimeSpan.FromMinutes(30);

    private readonly CoreApi _coreApi = new();
    private readonly SigningKey _nextKey = new("key-2");

    public ValueTask InitializeAsync() => _coreApi.InitializeAsync();

    public async ValueTask DisposeAsync()
    {
        _nextKey.Dispose();
        await _coreApi.DisposeAsync();
    }

    [Fact]
    public async Task Rotation_needs_no_restart_and_rejects_no_token()
    {
        await using var api = Start(minimumRefresh: ShortInterval, refresh: LongInterval);
        Assert.True(await IsSignedInAsync(api, _coreApi.Key));

        _coreApi.PublishedKeys = [_coreApi.Key, _nextKey];
        await Task.Delay(ShortInterval * 2, TestContext.Current.CancellationToken);

        Assert.True(await IsSignedInAsync(api, _nextKey));
        Assert.True(await IsSignedInAsync(api, _coreApi.Key));
    }

    [Fact]
    public async Task Removed_key_stops_working_after_the_regular_refresh()
    {
        await using var api = Start(minimumRefresh: ShortInterval, refresh: ShortInterval);
        Assert.True(await IsSignedInAsync(api, _coreApi.Key));

        _coreApi.PublishedKeys = [_nextKey];

        await Eventually.IsTrueAsync(async () => !await IsSignedInAsync(api, _coreApi.Key));
    }

    [Fact]
    public async Task Random_key_ids_do_not_flood_core_api()
    {
        await using var api = Start(minimumRefresh: LongInterval, refresh: LongInterval);
        Assert.True(await IsSignedInAsync(api, _coreApi.Key));

        var results = await Task.WhenAll(Enumerable.Range(0, 50).Select(async number =>
        {
            using var key = new SigningKey($"random-{number}");
            return await IsSignedInAsync(api, key);
        }));

        Assert.DoesNotContain(true, results);
        Assert.Equal(1, _coreApi.Requests);
    }

    [Fact]
    public async Task Service_starts_without_core_api_and_reads_the_keys_later()
    {
        _coreApi.Failure = CoreApiFailure.DroppedConnection;
        await using var api = Start(minimumRefresh: ShortInterval, refresh: LongInterval);
        using var client = api.CreateClient();

        using var health = await client.GetAsync("/health/live", TestContext.Current.CancellationToken);
        Assert.Equal(HttpStatusCode.OK, health.StatusCode);
        Assert.False(await IsSignedInAsync(api, _coreApi.Key));

        _coreApi.Failure = null;

        await Eventually.IsTrueAsync(() => IsSignedInAsync(api, _coreApi.Key));
    }

    [Theory]
    [InlineData(CoreApiFailure.DroppedConnection)]
    [InlineData(CoreApiFailure.ServerError)]
    [InlineData(CoreApiFailure.NotJson)]
    [InlineData(CoreApiFailure.NoKeys)]
    [InlineData(CoreApiFailure.NoAnswer)]
    [InlineData(CoreApiFailure.TooLarge)]
    [InlineData(CoreApiFailure.Redirect)]
    [InlineData(CoreApiFailure.PointNotOnTheCurve)]
    [InlineData(CoreApiFailure.ShortCoordinate)]
    [InlineData(CoreApiFailure.NotBase64)]
    public async Task Bad_answer_does_not_replace_the_known_keys(CoreApiFailure failure)
    {
        await using var api = Start(minimumRefresh: ShortInterval, refresh: ShortInterval);
        Assert.True(await IsSignedInAsync(api, _coreApi.Key));

        _coreApi.PublishedKeys = [_nextKey];
        _coreApi.Failure = failure;
        var requests = _coreApi.Requests;
        // More than one: the service gives up on a read that hangs.
        await Eventually.IsTrueAsync(() => Task.FromResult(_coreApi.Requests > requests + 2));

        Assert.True(await IsSignedInAsync(api, _coreApi.Key));
        Assert.False(await IsSignedInAsync(api, _nextKey));
    }

    private SocialChatApi Start(TimeSpan minimumRefresh, TimeSpan refresh) => new(_coreApi, settings: new Dictionary<string, string>
    {
        ["ServiceToken:MinimumRefreshInterval"] = minimumRefresh.ToString(),
        ["ServiceToken:RefreshInterval"] = refresh.ToString(),
        ["ServiceToken:ReadTimeout"] = "00:00:01",
    });

    /// <summary>A signed-in person gets 404 for an unknown path, anyone else 401.</summary>
    private static async Task<bool> IsSignedInAsync(SocialChatApi api, SigningKey key)
    {
        using var client = api.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", key.Sign(new()));
        using var response = await client.GetAsync("/v1/nothing-here", TestContext.Current.CancellationToken);
        Assert.True(response.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.Unauthorized, $"Unexpected {response.StatusCode}.");
        return response.StatusCode == HttpStatusCode.NotFound;
    }
}
