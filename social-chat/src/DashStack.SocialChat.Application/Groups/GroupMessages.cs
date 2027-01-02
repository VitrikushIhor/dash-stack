using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Domain.Groups;

namespace DashStack.SocialChat.Application.Groups;

internal static class GroupMessages
{
    /// <summary>
    /// Tells everyone who is in the group after a change what the chat says about it, like about a text. Call it after the commit.
    /// Who left or was removed gets nothing.
    /// </summary>
    public static void GroupChanged(this IMessageEvents events, Group after)
    {
        string[] memberIds = [.. after.MemberIds];
        foreach (var message in after.NewMessages)
        {
            events.MessageCreated(memberIds, MessageView.Create(after.Id, message));
        }
    }
}
