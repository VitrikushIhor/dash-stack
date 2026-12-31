using System.Security.Cryptography;
using System.Text;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>An ES256 key of core-api that signs service tokens in a test.</summary>
internal sealed class SigningKey(string id) : IDisposable
{
    private readonly ECDsa _key = ECDsa.Create(ECCurve.NamedCurves.nistP256);

    public PublicJwk PublicJwk
    {
        get
        {
            var point = _key.ExportParameters(includePrivateParameters: false).Q;
            return new PublicJwk(id, "EC", "P-256", Base64UrlEncoder.Encode(point.X), Base64UrlEncoder.Encode(point.Y), "ES256", "sig");
        }
    }

    public string Sign(ServiceToken token) => Sign(token, SecurityAlgorithms.EcdsaSha256);

    /// <summary>The XML name of ES256. The library can check such a signature, so only the algorithm list rejects it.</summary>
    public string SignWithAlgorithmAlias(ServiceToken token) => Sign(token, SecurityAlgorithms.EcdsaSha256Signature);

    /// <summary>The attack on services that trust "alg" of the token: the public key is used as an HMAC secret.</summary>
    public string SignWithHs256(ServiceToken token)
    {
        var secret = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_key.ExportSubjectPublicKeyInfoPem())) { KeyId = id };
        return Create(token, new SigningCredentials(secret, SecurityAlgorithms.HmacSha256));
    }

    public static string LeaveUnsigned(ServiceToken token) => Create(token, credentials: null);

    public void Dispose() => _key.Dispose();

    private string Sign(ServiceToken token, string algorithm) =>
        Create(token, new SigningCredentials(new ECDsaSecurityKey(_key) { KeyId = id }, algorithm));

    private static string Create(ServiceToken token, SigningCredentials? credentials) =>
        new JsonWebTokenHandler { SetDefaultTimesOnTokenCreation = false }.CreateToken(new SecurityTokenDescriptor
        {
            Issuer = token.Issuer,
            Audience = token.Audience,
            Expires = DateTime.UtcNow + token.Life,
            Claims = new Dictionary<string, object?>
            {
                ["sub"] = token.UserId,
                ["sessionId"] = token.SessionId,
                ["platformRole"] = token.PlatformRole,
            }
            .Where(claim => claim.Value is not null)
            .ToDictionary(claim => claim.Key, claim => claim.Value!),
            SigningCredentials = credentials,
        });
}

internal sealed record PublicJwk(string Kid, string Kty, string Crv, string X, string Y, string Alg, string Use);

internal sealed record ServiceToken
{
    public string Issuer { get; init; } = "dash-stack-auth";

    public string Audience { get; init; } = "dash-stack-social";

    public TimeSpan Life { get; init; } = TimeSpan.FromMinutes(5);

    public string? UserId { get; init; } = "cm5user0000";

    public string? SessionId { get; init; } = "cm5session0000";

    public string? PlatformRole { get; init; }
}
