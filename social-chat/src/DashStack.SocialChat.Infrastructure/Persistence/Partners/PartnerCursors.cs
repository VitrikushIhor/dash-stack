using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;
using DashStack.SocialChat.Application.Partners;
using Microsoft.AspNetCore.DataProtection;

namespace DashStack.SocialChat.Infrastructure.Persistence.Partners;

internal sealed class PartnerCursors(IDataProtectionProvider protection) : IPartnerCursors
{
    // Change the version when the cursor gets another shape, so an old one is rejected.
    private const string Purpose = "PartnerCursor.v1";

    // Names, because the number of an enum value can change between two versions of the service.
    private static readonly JsonSerializerOptions Json = new() { Converters = { new JsonStringEnumConverter() } };

    public string Write(string userId, PartnerCursor cursor) => ProtectorOf(userId).Protect(JsonSerializer.Serialize(cursor, Json));

    public PartnerCursor? Read(string userId, string text)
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
            return json is null ? null : JsonSerializer.Deserialize<PartnerCursor>(json, Json);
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

    private IDataProtector ProtectorOf(string userId) => protection.CreateProtector(Purpose, userId);
}
