namespace DashStack.SocialChat.Domain.Errors;

// From docs/scrum/backlog/chat.md §0.6. Add a code with the card that first returns it.
/// <summary>What the client reacts to.</summary>
public enum ErrorCode
{
    Unauthenticated,
    ValidationFailed,
    ProfileRequired,
    NotFound,
    NotAllowed,
    AlreadyPending,
    NoLongerActive,
    RateLimited,
    GroupFull,
    InternalError,
}
