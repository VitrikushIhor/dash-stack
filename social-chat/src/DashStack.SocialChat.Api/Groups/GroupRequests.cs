using System.ComponentModel;
using System.ComponentModel.DataAnnotations;
using DashStack.SocialChat.Application.Groups;
using DashStack.SocialChat.Domain.Groups;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Primitives;

namespace DashStack.SocialChat.Api.Groups;

// Every property accepts null and any text, so the domain can name each wrong field. The attributes only describe the contract
// in the OpenAPI document.
/// <summary>A new group.</summary>
internal sealed record CreateGroupRequest
{
    [Required, MinLength(GroupTitle.MinLength), MaxLength(GroupTitle.MaxLength)]
    [Description("Name of the group. Spaces around it are removed. The length is in Unicode characters.")]
    public string? Title { get; init; }

    [Required, MinLength(1)]
    [Description("People I have a one to one chat with. At most as many as I can invite in a day.")]
    public IReadOnlyList<string?>? InviteeIds { get; init; }

    public CreateGroupCommand ToCommand() => new(Title, InviteeIds ?? []);
}

/// <summary>A new name.</summary>
internal sealed record RenameGroupRequest
{
    [Required, MinLength(GroupTitle.MinLength), MaxLength(GroupTitle.MaxLength)]
    [Description("Spaces around it are removed. The length is in Unicode characters.")]
    public string? Title { get; init; }
}

/// <summary>More people for a group.</summary>
internal sealed record InvitePeopleRequest
{
    [Required, MinLength(1)]
    [Description("People I have a one to one chat with. At most as many as I can invite in a day.")]
    public IReadOnlyList<string?>? InviteeIds { get; init; }
}

// StringValues keeps repeated parameters apart, as in PartnerSearchRequest.
/// <summary>Which part of my invites to list.</summary>
internal sealed record InviteListRequest
{
    [FromQuery(Name = "cursor")]
    [Description("nextCursor of the page before. It works only for the same person.")]
    public StringValues? Cursor { get; init; }
}
