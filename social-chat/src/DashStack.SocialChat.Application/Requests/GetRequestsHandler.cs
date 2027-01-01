using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Application.Partners;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Application.Requests;

/// <summary>All values from the address, because it can repeat a parameter.</summary>
public sealed record GetRequestsQuery(IReadOnlyList<string?> Box, IReadOnlyList<string?> Cursor);

/// <summary>Reads my open requests. Without a profile there are none.</summary>
public sealed class GetRequestsHandler(
    IRequestRepository requests,
    IPartnerRepository partners,
    IRequestCursors cursors,
    TimeProvider time)
{
    public const int PageSize = 20;

    public async Task<Result<RequestPage>> HandleAsync(CurrentUser user, GetRequestsQuery query, CancellationToken cancellationToken)
    {
        var box = ReadBox(query.Box, out var boxError);
        var after = ReadCursor(user, query.Cursor, box, out var cursorError);
        FieldError[] errors =
        [
            .. Named(nameof(GetRequestsQuery.Box), boxError),
            .. Named(nameof(GetRequestsQuery.Cursor), cursorError),
        ];
        if (box is null || errors is not [])
        {
            return new Failure(ErrorCode.ValidationFailed, errors);
        }

        // One more than a page shows whether there is a next one.
        var now = time.GetUtcNow();
        var found = await requests.ListOpenAsync(new RequestSearch(user.Id, box.Value, after, PageSize + 1, now), cancellationToken);
        var totalCount = await requests.CountOpenAsync(user.Id, box.Value, now, cancellationToken);
        var page = found.Take(PageSize).ToList();

        var people = (await partners.FindManyAsync([.. page.Select(OtherId)], cancellationToken))
            .ToDictionary(partner => partner.Profile.UserId, partner => partner.Profile);

        return new RequestPage(
            [.. page.Where(request => people.ContainsKey(OtherId(request))).Select(request => RequestView.Create(request, user.Id, people[OtherId(request)]))],
            found.Count > PageSize ? cursors.Write(user.Id, new RequestCursor(box.Value, new RequestPosition(page[^1].SentAt, page[^1].Id))) : null,
            totalCount);

        string OtherId(ChatRequest request) => request.SenderId == user.Id ? request.RecipientId : request.SenderId;
    }

    private static IEnumerable<FieldError> Named(string field, FieldErrorReason? reason) =>
        reason is null ? [] : [new FieldError(field, reason.Value)];

    private static RequestBox? ReadBox(IReadOnlyList<string?> values, out FieldErrorReason? error)
    {
        error = FieldErrorReason.TooMany;
        if (values.Count > 1)
        {
            return null;
        }

        error = FieldErrorReason.Required;
        if (values is not [{ } text] || string.IsNullOrWhiteSpace(text))
        {
            return null;
        }

        var box = RequestBoxCode.Parse(text);
        error = box is null ? FieldErrorReason.NotSupported : null;
        return box;
    }

    // With a wrong box there is nothing to compare the cursor with, but an unreadable one is still named.
    private RequestPosition? ReadCursor(CurrentUser user, IReadOnlyList<string?> values, RequestBox? box, out FieldErrorReason? error)
    {
        error = values.Count > 1 ? FieldErrorReason.TooMany : null;
        if (values is not [{ } text] || string.IsNullOrWhiteSpace(text))
        {
            return null;
        }

        var cursor = cursors.Read(user.Id, text);
        if (cursor is null || (box is not null && cursor.Box != box))
        {
            error = FieldErrorReason.NotSupported;
            return null;
        }

        return cursor.Position;
    }
}
