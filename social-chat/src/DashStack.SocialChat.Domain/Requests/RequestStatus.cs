namespace DashStack.SocialChat.Domain.Requests;

/// <summary>The state of a chat request. PENDING is open and waits for an answer; every other state is final.</summary>
public enum RequestStatus
{
    Pending,
    Accepted,
    Declined,
    Cancelled,
    Expired,
}
