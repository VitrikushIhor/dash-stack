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
        try
        {
            return JsonSerializer.Deserialize<PartnerCursor>(ProtectorOf(userId).Unprotect(text), Json);
        }
        catch (Exception exception) when (exception is CryptographicException or JsonException)
        {
            return null;
        }
    }

    private IDataProtector ProtectorOf(string userId) => protection.CreateProtector(Purpose, userId);
}
