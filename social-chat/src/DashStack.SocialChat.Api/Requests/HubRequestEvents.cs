using DashStack.SocialChat.Api.Hubs;
using DashStack.SocialChat.Application.Requests;
using Microsoft.AspNetCore.SignalR;

namespace DashStack.SocialChat.Api.Requests;

internal sealed partial class HubRequestEvents(IHubContext<ChatHub> hub, ILogger<HubRequestEvents> logger) : IRequestEvents
{
    // A tab that reads nothing must not hold the answer to the person who acts.
    private static readonly TimeSpan SendTimeout = TimeSpan.FromSeconds(2);

    public Task RequestReceivedAsync(string recipientId, RequestView request) =>
        SendAsync(recipientId, "RequestReceived", request.Id, request);

    public Task RequestAcceptedAsync(string senderId, AcceptedRequest request) =>
        SendAsync(senderId, "RequestAccepted", request.Id, request);

    private async Task SendAsync(string userId, string name, Guid requestId, object request)
    {
        try
        {
            await hub.Clients.User(userId).SendAsync(name, request).WaitAsync(SendTimeout);
        }
#pragma warning disable CA1031 // The change is already saved, so no error of the broadcast may reach the caller.
        catch (Exception error)
#pragma warning restore CA1031
        {
            LogNotSent(name, requestId, error.GetType().Name);
        }
    }

    // Only the type: the text of an error can have a part of the event.
    [LoggerMessage(Level = LogLevel.Warning, Message = "{Event} of request {RequestId} was not sent: {Error}")]
    private partial void LogNotSent(string @event, Guid requestId, string error);
}
