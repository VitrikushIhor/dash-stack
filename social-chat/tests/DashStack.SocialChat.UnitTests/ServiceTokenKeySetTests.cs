using System.Net;
using System.Security.Cryptography;
using DashStack.SocialChat.Api.Authentication;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace DashStack.SocialChat.UnitTests;

public sealed class ServiceTokenKeySetTests : IDisposable
{
    private static readonly TimeSpan AlmostMaximumAge = ServiceTokenOptions.MaximumKeyAge - TimeSpan.FromSeconds(1);

    private readonly ManualTime _time = new();
    private readonly CoreApiStub _coreApi = new();
    private readonly ServiceTokenKeySet _keySet;

    public ServiceTokenKeySetTests()
    {
        var options = Options.Create(new ServiceTokenOptions { KeySetUrl = new Uri("http://core-api.test/jwks.json") });
        _keySet = new ServiceTokenKeySet(_coreApi, options, _time, NullLogger<ServiceTokenKeySet>.Instance);
    }

    public void Dispose() => _coreApi.Dispose();

    [Fact]
    public async Task Keys_are_dropped_an_hour_after_the_last_successful_read()
    {
        Assert.Empty(_keySet.Keys);
        Assert.True(await _keySet.RefreshAsync());

        _coreApi.IsAvailable = false;
        _time.Advance(AlmostMaximumAge);
        Assert.False(await _keySet.RefreshAsync());
        Assert.Single(_keySet.Keys);

        _time.Advance(TimeSpan.FromSeconds(1));
        Assert.Empty(_keySet.Keys);

        _coreApi.IsAvailable = true;
        _time.Advance(TimeSpan.FromSeconds(10));
        Assert.True(await _keySet.RefreshAsync());
        Assert.Single(_keySet.Keys);
    }

    [Fact]
    public async Task Successful_read_starts_the_hour_again()
    {
        await _keySet.RefreshAsync();
        _time.Advance(AlmostMaximumAge);
        await _keySet.RefreshAsync();

        _time.Advance(AlmostMaximumAge);

        Assert.Single(_keySet.Keys);
    }

    private sealed class ManualTime : TimeProvider
    {
        private long _ticks;

        public override long TimestampFrequency => TimeSpan.TicksPerSecond;

        public override long GetTimestamp() => _ticks;

        public void Advance(TimeSpan time) => _ticks += time.Ticks;
    }

    private sealed class CoreApiStub : HttpMessageHandler, IHttpClientFactory
    {
        private readonly string _keySet = CreateKeySet();

        public bool IsAvailable { get; set; } = true;

        public HttpClient CreateClient(string name) => new(this, disposeHandler: false);

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(IsAvailable
                ? new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(_keySet) }
                : new HttpResponseMessage(HttpStatusCode.ServiceUnavailable));

        private static string CreateKeySet()
        {
            using var key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
            var point = key.ExportParameters(includePrivateParameters: false).Q;
            return $$"""
                {"keys":[{"kid":"key-1","kty":"EC","crv":"P-256","x":"{{Base64UrlEncoder.Encode(point.X)}}","y":"{{Base64UrlEncoder.Encode(point.Y)}}"}]}
                """;
        }
    }
}
