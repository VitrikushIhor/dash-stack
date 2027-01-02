namespace DashStack.SocialChat.Domain.Conversations;

/// <summary>What happened in a group.</summary>
public enum SystemEvent
{
    Created,
    Joined,
    Left,

    /// <summary>The owner removed somebody.</summary>
    Removed,
    Renamed,

    /// <summary>The owner left, and the longest-standing member is the owner now.</summary>
    OwnerChanged,
}
