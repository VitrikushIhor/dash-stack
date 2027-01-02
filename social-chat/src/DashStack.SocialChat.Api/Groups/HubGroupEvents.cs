using DashStack.SocialChat.Api.Hubs;
using DashStack.SocialChat.Application.Groups;
using Microsoft.AspNetCore.SignalR;

namespace DashStack.SocialChat.Api.Groups;

internal sealed partial class HubGroupEvents(IHubContext<ChatHub> hub, ILogger<HubGroupEvents> logger) : IGroupEvents
{
    // Nobody waits for the tasks: a tab that reads nothing would hold the person who acts. They handle their own errors.
    public void InviteReceived(string inviteeId, GroupInviteView invite) =>
        _ = SendAsync([inviteeId], "GroupInviteReceived", invite.Id, invite);

    public void GroupUpdated(IReadOnlyList<string> memberIds, GroupUpdate update) =>
        _ = SendAsync(memberIds, "GroupUpdated", update.ConversationId, update);

    public void MembershipChanged(IReadOnlyList<string> userIds, MembershipChange change) =>
        _ = SendAsync(userIds, "GroupMembershipChanged", change.ConversationId, change);

    private async Task SendAsync(IReadOnlyList<string> userIds, string name, Guid subjectId, object data)
    {
        try
        {
            await hub.Clients.Users(userIds).SendAsync(name, data);
        }
#pragma warning disable CA1031 // The change is already saved, so no error of the broadcast may reach the caller.
        catch (Exception error)
#pragma warning restore CA1031
        {
            LogNotSent(name, subjectId, error.GetType().Name);
        }
    }

    // Only the type: the text of an error can have a part of the event, such as the name of the group.
    [LoggerMessage(Level = LogLevel.Warning, Message = "{Event} about {SubjectId} was not sent: {Error}")]
    private partial void LogNotSent(string @event, Guid subjectId, string error);
}
