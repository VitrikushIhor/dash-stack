namespace DashStack.SocialChat.Application.Conversations;

/// <summary>
/// Tells every open tab of people about a change in a chat. Call it after the commit. It never throws and does not wait
/// until the tabs have read the event: REST shows the same, so a lost event loses nothing.
/// </summary>
public interface IMessageEvents
{
    void MessageCreated(IReadOnlyList<string> memberIds, MessageView message);

    void ReadUpdated(IReadOnlyList<string> userIds, ReadUpdate update);

    void ReadCountsUpdated(string authorId, ReadCountsUpdate update);
}
