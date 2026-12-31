using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace DashStack.SocialChat.Api.Authentication;

/// <summary>
/// Public keys of core-api, kept in memory. A failed read keeps the known keys. The ConfigurationManager of
/// Microsoft.IdentityModel is not used: until its first successful read it asks core-api again for every token.
/// </summary>
internal sealed partial class ServiceTokenKeySet(
    IHttpClientFactory httpClients,
    IOptions<ServiceTokenOptions> options,
    TimeProvider time,
    ILogger<ServiceTokenKeySet> logger)
{
    public const string HttpClientName = "core-api-keys";

    private readonly Lock _lock = new();
    private volatile IReadOnlyList<SecurityKey> _keys = [];
    private Task<bool>? _lastRead;
    private long _lastReadStarted;

    public IReadOnlyList<SecurityKey> Keys => _keys;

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
            var keys = keySet.Keys.Where(IsSigningKey).ToArray<SecurityKey>();
            if (keys.Length == 0)
            {
                LogNoUsableKey(logger);
                return false;
            }

            _keys = keys;
            return true;
        }
        // Every kind: a wrong answer from core-api must not stop the refresher, and with it the service.
        catch (Exception exception)
        {
            LogReadFailed(logger, exception);
            return false;
        }
    }

    private static bool IsSigningKey(JsonWebKey key) =>
        key is { Kty: JsonWebAlgorithmsKeyTypes.EllipticCurve, Crv: JsonWebKeyECTypes.P256, KeyId.Length: > 0 };

    [LoggerMessage(LogLevel.Warning, "Could not read the service token keys from core-api. Known keys stay in use.")]
    private static partial void LogReadFailed(ILogger logger, Exception exception);

    [LoggerMessage(LogLevel.Warning, "The key set of core-api has no usable key. Known keys stay in use.")]
    private static partial void LogNoUsableKey(ILogger logger);
}
