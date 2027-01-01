using DashStack.SocialChat.Application.Conversations;
using Microsoft.AspNetCore.DataProtection;

namespace DashStack.SocialChat.Infrastructure.Persistence.Conversations;

internal sealed class ConversationCursors(IDataProtectionProvider protection) : IConversationCursors
{
    private readonly EncryptedCursor<ConversationCursor> _cursor = new(protection, "ConversationCursor.v1");

    public string Write(string userId, ConversationCursor cursor) => _cursor.Write(userId, cursor);

    public ConversationCursor? Read(string userId, string text) => _cursor.Read(userId, text);
}
