namespace DashStack.SocialChat.Application.Conversations;

/// <summary>
/// Tells every open tab of the members about a message. Call it after the commit. It never throws and does not wait until
/// the tabs have read the event: the history shows the same, so a lost event loses nothing.
/// </summary>
public interface IMessageEvents
{
    void MessageCreated(IReadOnlyList<string> memberIds, MessageView message);
}
