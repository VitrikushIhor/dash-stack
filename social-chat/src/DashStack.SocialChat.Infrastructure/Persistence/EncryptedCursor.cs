using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.DataProtection;

namespace DashStack.SocialChat.Infrastructure.Persistence;

/// <summary>Writes a place in a list as encrypted text that works only for one person.</summary>
/// <param name="protection">Has the keys.</param>
/// <param name="purpose">Name and version of the cursor. Change the version when it gets another shape, so an old one is rejected.</param>
internal sealed class EncryptedCursor<TCursor>(IDataProtectionProvider protection, string purpose)
    where TCursor : class
{
    // Names, because the number of an enum value can change between two versions of the service.
    private static readonly JsonSerializerOptions Json = new() { Converters = { new JsonStringEnumConverter() } };

    public string Write(string userId, TCursor cursor) => ProtectorOf(userId).Protect(JsonSerializer.Serialize(cursor, Json));

    /// <summary>Returns null for a text that <see cref="Write"/> did not make for this person.</summary>
    public TCursor? Read(string userId, string text)
    {
        var protector = ProtectorOf(userId);
        var json = Decrypt(protector, text);
        if (json is null)
        {
            // The error is the same when the keys cannot be read from the database. Encrypting needs them too, so then it
            // throws here, and a correct cursor is not called wrong. The second try is for keys that came back meanwhile.
            protector.Protect("");
            json = Decrypt(protector, text);
        }

        try
        {
            return json is null ? null : JsonSerializer.Deserialize<TCursor>(json, Json);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static string? Decrypt(IDataProtector protector, string text)
    {
        try
        {
            return protector.Unprotect(text);
        }
        catch (CryptographicException)
        {
            return null;
        }
    }

    private IDataProtector ProtectorOf(string userId) => protection.CreateProtector(purpose, userId);
}
