using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace DashStack.SocialChat.Api.Authentication;

/// <summary>Validates a token with the known keys. For an unknown key ID it reads the keys again and tries once more.</summary>
internal sealed class ServiceTokenHandler(ServiceTokenKeySet keySet) : JsonWebTokenHandler
{
    public override async Task<TokenValidationResult> ValidateTokenAsync(
        string token,
        TokenValidationParameters validationParameters)
    {
        var knownKeys = keySet.Keys;
        var result = await ValidateAsync(token, validationParameters, knownKeys);
        if (result.Exception is not SecurityTokenSignatureKeyNotFoundException)
        {
            return result;
        }

        await keySet.RefreshAsync();
        var currentKeys = keySet.Keys;
        return ReferenceEquals(currentKeys, knownKeys)
            ? result
            : await ValidateAsync(token, validationParameters, currentKeys);
    }

    private Task<TokenValidationResult> ValidateAsync(
        string token,
        TokenValidationParameters validationParameters,
        IReadOnlyList<SecurityKey> keys)
    {
        var parameters = validationParameters.Clone();
        parameters.IssuerSigningKeys = keys;
        return base.ValidateTokenAsync(token, parameters);
    }
}
