using DashStack.SocialChat.Application.Groups;
using DashStack.SocialChat.Application.Requests;
using Microsoft.AspNetCore.DataProtection;

namespace DashStack.SocialChat.Infrastructure.Persistence.Groups;

internal sealed class InviteCursors(IDataProtectionProvider protection) : IInviteCursors
{
    private readonly EncryptedCursor<RequestPosition> _cursor = new(protection, "InviteCursor.v1");

    public string Write(string userId, RequestPosition position) => _cursor.Write(userId, position);

    public RequestPosition? Read(string userId, string text) => _cursor.Read(userId, text);
}
