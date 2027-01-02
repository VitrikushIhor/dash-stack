using DashStack.SocialChat.Domain.Conversations;

namespace DashStack.SocialChat.Domain.Groups;

/// <summary>A person in a group.</summary>
/// <param name="UserId">Who.</param>
/// <param name="Role">A group has exactly one owner.</param>
/// <param name="JoinedSeq">The last message before this person joined. They see only later ones.</param>
/// <param name="JoinedAt">Different for every member of a group, and later for a person who joined later.</param>
public sealed record GroupMember(string UserId, MemberRole Role, long JoinedSeq, DateTimeOffset JoinedAt);
