namespace DashStack.SocialChat.Domain.Conversations;

/// <summary>OWNER renames a group, invites people and removes them. Everyone in a DIRECT chat is a MEMBER.</summary>
public enum MemberRole
{
    Owner,
    Member,
}
