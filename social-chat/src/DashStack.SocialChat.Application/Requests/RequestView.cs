using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Application.Requests;

// Never add the state or the time of an answer: the sender must not learn about a decline.
/// <summary>An open request as one of the two people sees it.</summary>
/// <param name="Id">ID of the request.</param>
/// <param name="Box">INCOMING when I received it, OUTGOING when I sent it.</param>
/// <param name="Partner">The other person.</param>
/// <param name="Intro">What the sender wrote.</param>
/// <param name="SentAt">When it was sent.</param>
/// <param name="ExpiresAt">It can be accepted until this moment.</param>
public sealed record RequestView(
    Guid Id,
    RequestBox Box,
    PublicProfile Partner,
    string Intro,
    DateTimeOffset SentAt,
    DateTimeOffset ExpiresAt)
{
    internal static RequestView Create(ChatRequest request, string viewerId, PublicProfile partner) =>
        new(request.Id, request.BoxOf(viewerId), partner, request.Intro, request.SentAt, request.ExpiresAt);
}

/// <summary>My request that the other person accepted, with the chat that it opened.</summary>
public sealed record AcceptedRequest(
    Guid Id,
    RequestBox Box,
    PublicProfile Partner,
    string Intro,
    DateTimeOffset SentAt,
    DateTimeOffset ExpiresAt,
    Guid ConversationId);

/// <summary>The chat of an accepted request.</summary>
public sealed record OpenedChat(Guid ConversationId);

/// <summary>A part of a list of open requests.</summary>
/// <param name="Items">The newest first.</param>
/// <param name="NextCursor">Send it as <c>cursor</c> with the same box to get the next page. Null on the last page.</param>
/// <param name="TotalCount">Number of open requests on all pages.</param>
public sealed record RequestPage(IReadOnlyList<RequestView> Items, string? NextCursor, int TotalCount);

/// <summary>Numbers that show what waits for me.</summary>
/// <param name="OpenRequests">Received requests that wait for my answer.</param>
/// <param name="UnreadMessages">The sum of <c>unreadCount</c> of all my chats.</param>
/// <param name="OpenGroupInvites">Invites to groups that wait for my answer.</param>
public sealed record Counters(int OpenRequests, int UnreadMessages, int OpenGroupInvites);
