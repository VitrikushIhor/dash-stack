using DashStack.SocialChat.Application.Groups;
using DashStack.SocialChat.Application.Identity;
using DashStack.SocialChat.Application.Partners;
using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Application.Conversations;

/// <summary>All values from the address, because it can repeat a parameter.</summary>
public sealed record GetConversationsQuery(IReadOnlyList<string?> Kind, IReadOnlyList<string?> Cursor);

/// <summary>Reads my chats with their last messages.</summary>
public sealed class GetConversationsHandler(
    IConversationReader conversations,
    IPartnerRepository partners,
    IGroupReader groups,
    IConversationCursors cursors)
{
    public const int PageSize = 20;

    public async Task<Result<ConversationPage>> HandleAsync(CurrentUser user, GetConversationsQuery query, CancellationToken cancellationToken)
    {
        var kind = ReadKind(query.Kind, out var kindError);
        var cursor = ReadCursor(user, query.Cursor, out var cursorError);
        // With a wrong kind there is nothing to compare the cursor with, but an unreadable one is still named.
        if (cursor is not null && kindError is null && cursor.Kind != kind)
        {
            cursorError = FieldErrorReason.NotSupported;
        }

        FieldError[] errors =
        [
            .. QueryValue.Named(nameof(GetConversationsQuery.Kind), kindError),
            .. QueryValue.Named(nameof(GetConversationsQuery.Cursor), cursorError),
        ];
        if (errors is not [])
        {
            return new Failure(ErrorCode.ValidationFailed, errors);
        }

        // One more than a page shows whether there is a next one.
        var found = await conversations.ListAsync(new ConversationSearch(user.Id, kind, cursor?.Position, PageSize + 1), cancellationToken);
        var page = found.Take(PageSize).ToList();
        var profiles = (await partners.FindManyAsync([.. page.Select(chat => chat.PartnerId).OfType<string>()], cancellationToken))
            .ToDictionary(partner => partner.Profile.UserId, partner => partner.Profile);
        var people = await groups.FindPeopleOfAsync(page.LastGroupMessages(), cancellationToken);

        return new ConversationPage(
            [.. page.Select(chat => ConversationView.Create(chat, chat.PartnerId is null ? null : profiles.GetValueOrDefault(chat.PartnerId), people))],
            found.Count > PageSize
                ? cursors.Write(user.Id, new ConversationCursor(kind, new ConversationPosition(page[^1].UpdatedAt, page[^1].Id)))
                : null);
    }

    private static ConversationKind? ReadKind(IReadOnlyList<string?> values, out FieldErrorReason? error)
    {
        if (QueryValue.Single(values, out error) is not { } text)
        {
            return null;
        }

        if (EnumCode.TryParse<ConversationKind>(text, out var kind))
        {
            return kind;
        }

        error = FieldErrorReason.NotSupported;
        return null;
    }

    private ConversationCursor? ReadCursor(CurrentUser user, IReadOnlyList<string?> values, out FieldErrorReason? error)
    {
        if (QueryValue.Single(values, out error) is not { } text)
        {
            return null;
        }

        var cursor = cursors.Read(user.Id, text);
        error = cursor is null ? FieldErrorReason.NotSupported : null;
        return cursor;
    }
}
