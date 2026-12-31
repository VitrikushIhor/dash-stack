using System.Security.Cryptography;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace DashStack.SocialChat.Api.Authentication;

/// <summary>
/// Public keys of core-api, kept in memory. A failed read keeps the known keys, but not longer than
/// <see cref="ServiceTokenOptions.MaximumKeyAge"/>. The ConfigurationManager of Microsoft.IdentityModel is not used:
/// until its first successful read it asks core-api again for every token.
/// </summary>
internal sealed partial class ServiceTokenKeySet(
    IHttpClientFactory httpClients,
    IOptions<ServiceTokenOptions> options,
    TimeProvider time,
    ILogger<ServiceTokenKeySet> logger)
{
    public const string HttpClientName = "core-api-keys";

    private readonly Lock _lock = new();
    private volatile KnownKeys? _known;
    private Task<bool>? _lastRead;
    private long _lastReadStarted;

    /// <summary>The trusted keys. Empty before the first successful read and when that read is too old.</summary>
    public IReadOnlyList<SecurityKey> Keys =>
        _known is { } known && time.GetElapsedTime(known.ReadAt) < ServiceTokenOptions.MaximumKeyAge ? known.Keys : [];

    /// <summary>
    /// Reads the keys again, or returns the last read when it is still running or too recent. So tokens with random
    /// key IDs cannot flood core-api. The result is false when that read failed.
    /// </summary>
    public Task<bool> RefreshAsync()
    {
        lock (_lock)
        {
            if (_lastRead is null || (_lastRead.IsCompleted && IsReadAllowed()))
            {
                _lastReadStarted = time.GetTimestamp();
                _lastRead = ReadAsync();
            }

            return _lastRead;
        }
    }

    private bool IsReadAllowed() => time.GetElapsedTime(_lastReadStarted) >= options.Value.MinimumRefreshInterval;

    private async Task<bool> ReadAsync()
    {
        try
        {
            using var client = httpClients.CreateClient(HttpClientName);
            var keySet = new JsonWebKeySet(await client.GetStringAsync(options.Value.KeySetUrl));
            var keys = keySet.Keys.Select(TryImport).OfType<SecurityKey>().ToArray();
            if (keys.Length == 0)
            {
                LogNoUsableKey(logger);
                return false;
            }

            _known = new KnownKeys(keys, time.GetTimestamp());
            return true;
        }
        // Every kind: a wrong answer from core-api must not stop the refresher, and with it the service.
        catch (Exception exception)
        {
            LogReadFailed(logger, exception);
            return false;
        }
    }

    /// <summary>The key, or null when it is not a P-256 key with an ID or its point is not on the curve.</summary>
    private static ECDsaSecurityKey? TryImport(JsonWebKey key)
    {
        if (key is not { Kty: JsonWebAlgorithmsKeyTypes.EllipticCurve, Crv: JsonWebKeyECTypes.P256, KeyId.Length: > 0 })
        {
            return null;
        }

        try
        {
            var publicKey = ECDsa.Create(new ECParameters
            {
                Curve = ECCurve.NamedCurves.nistP256,
                Q = new ECPoint { X = Base64UrlEncoder.DecodeBytes(key.X), Y = Base64UrlEncoder.DecodeBytes(key.Y) },
            });
            return new ECDsaSecurityKey(publicKey) { KeyId = key.KeyId };
        }
        catch (Exception exception) when (exception is CryptographicException or FormatException or ArgumentException)
        {
            return null;
        }
    }

    [LoggerMessage(LogLevel.Warning, "Could not read the service token keys from core-api.")]
    private static partial void LogReadFailed(ILogger logger, Exception exception);

    [LoggerMessage(LogLevel.Warning, "The key set of core-api has no usable key.")]
    private static partial void LogNoUsableKey(ILogger logger);

    private sealed record KnownKeys(IReadOnlyList<SecurityKey> Keys, long ReadAt);
}
