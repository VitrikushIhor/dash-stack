namespace DashStack.SocialChat.Application.Requests;

/// <summary>
/// Tells every open tab of a person about a request. Call it after the commit. It never throws: the lists show the same, so
/// a lost event loses nothing.
/// </summary>
public interface IRequestEvents
{
    Task RequestReceivedAsync(string recipientId, RequestView request);

    Task RequestAcceptedAsync(string senderId, AcceptedRequest request);
}
