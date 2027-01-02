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

    /// <summary>The new numbers are not known, so the authors are not told. This only writes it to the logs.</summary>
    /// <param name="conversationId">The group.</param>
    /// <param name="errorType">The type of the error and never its text.</param>
    void ReadCountsFailed(Guid conversationId, string errorType);
}
