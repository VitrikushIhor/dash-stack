namespace DashStack.SocialChat.Application.Conversations;

/// <summary>How fast one person can send.</summary>
public interface IMessageLimits
{
    /// <summary>Counts a message. Null when it is allowed, otherwise when the next one is; then it does not count.</summary>
    DateTimeOffset? CountMessage(string userId);

    /// <summary>Counts a look for an already saved message above the limit. False when there were too many of them.</summary>
    bool CountRepeat(string userId);
}
