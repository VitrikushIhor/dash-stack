using DashStack.SocialChat.Application.Requests;
using Microsoft.AspNetCore.DataProtection;

namespace DashStack.SocialChat.Infrastructure.Persistence.Requests;

internal sealed class RequestCursors(IDataProtectionProvider protection) : IRequestCursors
{
    private readonly EncryptedCursor<RequestCursor> _cursor = new(protection, "RequestCursor.v1");

    public string Write(string userId, RequestCursor cursor) => _cursor.Write(userId, cursor);

    public RequestCursor? Read(string userId, string text) => _cursor.Read(userId, text);
}
