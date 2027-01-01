using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Application.Requests;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Partners;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Application.Partners;

/// <summary>The cursor has all values from the address, like the filters.</summary>
public sealed record SearchPartnersQuery(PartnerFilterDraft Filter, IReadOnlyList<string?> Cursor);

/// <summary>Finds people to practise with. Searching also counts as activity.</summary>
public sealed class SearchPartnersHandler(
    IProfileRepository profiles,
    IPartnerRepository partners,
    IRequestRepository requests,
    IPartnerCursors cursors,
    TimeProvider time)
{
    public const int PageSize = 20;

    public async Task<Result<PartnerPage>> HandleAsync(CurrentUser user, SearchPartnersQuery query, CancellationToken cancellationToken)
    {
        var filter = PartnerFilter.Create(query.Filter);
        var cursorError = ReadCursor(user, query.Cursor, filter.Value, out var after);
        if (!filter.IsSuccess || cursorError is not null)
        {
            return new Failure(ErrorCode.ValidationFailed, [.. filter.Failure?.Fields ?? [], .. cursorError is null ? [] : new[] { cursorError }]);
        }

        if (await profiles.FindMineAsync(user.Id, cancellationToken) is not { } stored)
        {
            return new Failure(ErrorCode.ProfileRequired);
        }

        var now = time.GetUtcNow();
        await profiles.RecordActivityIfOldAsync(user.Id, stored.LastActiveAt, now, cancellationToken);

        // One more than a page shows whether there is a next one.
        var found = await partners.SearchAsync(
            new PartnerSearch(user.Id, stored.Profile, filter.Value, after, PageSize + 1),
            cancellationToken);
        var page = found.Take(PageSize).ToList();
        var between = (await requests.FindBetweenAsync(
                user.Id,
                [.. page.Select(ranked => ranked.Partner.Profile.UserId)],
                now - ChatRequest.Wait,
                cancellationToken))
            .ToLookup(request => request.SenderId == user.Id ? request.RecipientId : request.SenderId);

        return new PartnerPage(
            [.. page.Select(ranked => Partner.Create(
                ranked.Partner,
                stored.Profile,
                new Contact(user.Id, [.. between[ranked.Partner.Profile.UserId]], ConversationId: null),
                now))],
            found.Count > PageSize ? cursors.Write(user.Id, new PartnerCursor(filter.Value, page[^1].Position)) : null);
    }

    // With wrong filters there is nothing to compare the cursor with, but an unreadable one is still named.
    private FieldError? ReadCursor(CurrentUser user, IReadOnlyList<string?> values, PartnerFilter? filter, out PartnerPosition? after)
    {
        after = null;
        if (values.Count > 1)
        {
            return new FieldError(nameof(SearchPartnersQuery.Cursor), FieldErrorReason.TooMany);
        }

        if (values is not [{ } text] || string.IsNullOrWhiteSpace(text))
        {
            return null;
        }

        var cursor = cursors.Read(user.Id, text);
        if (cursor is null || (filter is not null && cursor.Filter != filter))
        {
            return new FieldError(nameof(SearchPartnersQuery.Cursor), FieldErrorReason.NotSupported);
        }

        after = cursor.Position;
        return null;
    }
}
