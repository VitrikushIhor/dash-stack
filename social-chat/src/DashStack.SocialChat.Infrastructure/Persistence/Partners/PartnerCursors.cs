using DashStack.SocialChat.Application.Partners;
using Microsoft.AspNetCore.DataProtection;

namespace DashStack.SocialChat.Infrastructure.Persistence.Partners;

internal sealed class PartnerCursors(IDataProtectionProvider protection) : IPartnerCursors
{
    private readonly EncryptedCursor<PartnerCursor> _cursor = new(protection, "PartnerCursor.v1");

    public string Write(string userId, PartnerCursor cursor) => _cursor.Write(userId, cursor);

    public PartnerCursor? Read(string userId, string text) => _cursor.Read(userId, text);
}
