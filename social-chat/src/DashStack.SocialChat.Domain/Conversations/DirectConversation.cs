namespace DashStack.SocialChat.Domain.Conversations;

/// <summary>A new one to one chat. Its two members are the pair.</summary>
public sealed record DirectConversation(Guid Id, UserPair Members, DateTimeOffset CreatedAt);
