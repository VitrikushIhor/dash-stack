using DashStack.SocialChat.Api.Authentication;
using DashStack.SocialChat.Api.Errors;
using DashStack.SocialChat.Api.Limits;
using DashStack.SocialChat.Application.Groups;
using DashStack.SocialChat.Application.Requests;
using DashStack.SocialChat.Domain.Errors;
using Microsoft.AspNetCore.Http.HttpResults;

namespace DashStack.SocialChat.Api.Groups;

internal static class GroupEndpoints
{
    private const string NotMember = "404 NOT_FOUND: there is no such group, or I am not a member.";

    public static void AddGroups(this IServiceCollection services)
    {
        services.AddScoped<CreateGroupHandler>();
        services.AddScoped<RenameGroupHandler>();
        services.AddScoped<GetGroupMembersHandler>();
        services.AddScoped<RemoveMemberHandler>();
        services.AddScoped<GetSentInvitesHandler>();
        services.AddScoped<InvitePeopleHandler>();
        services.AddScoped<GetMyInvitesHandler>();
        services.AddScoped<AcceptInviteHandler>();
        services.AddScoped<DeclineInviteHandler>();
        services.AddSingleton<IGroupEvents, HubGroupEvents>();
    }

    public static void MapGroupEndpoints(this IEndpointRouteBuilder endpoints)
    {
        MapGroups(endpoints.MapGroup("/v1/groups").WithTags("Groups").ProducesErrors(ErrorCode.Unauthenticated, ErrorCode.InternalError));
        MapMyInvites(endpoints.MapGroup("/v1/group-invites").WithTags("Group invites").ProducesErrors(ErrorCode.Unauthenticated, ErrorCode.InternalError));
    }

    private static void MapGroups(RouteGroupBuilder groups)
    {
        groups.MapPost("", CreateAsync)
            .WithName("CreateGroup")
            .WithSummary("Create a group and invite people to it")
            .WithDescription(
                "All or nothing. 403 NOT_ALLOWED: I have no one to one chat with at least one of them. 404 PROFILE_REQUIRED: I have "
                + "no profile. 429 RATE_LIMITED: limitedAction says which limit of a day is reached; without it, I have "
                + "changed groups too often in the last minute.")
            .LimitCalls(CallLimits.GroupChanges)
            .ProducesBodyErrors()
            .ProducesErrors(ErrorCode.ProfileRequired, ErrorCode.NotAllowed);

        groups.MapPatch("/{id:guid}", RenameAsync)
            .WithName("RenameGroup")
            .WithSummary("Rename my group")
            .WithDescription($"403 NOT_ALLOWED: I am not the owner. {NotMember}")
            .LimitCalls(CallLimits.GroupChanges)
            .ProducesBodyErrors()
            .ProducesErrors(ErrorCode.NotFound, ErrorCode.NotAllowed);

        groups.MapGet("/{id:guid}/members", ListMembersAsync)
            .WithName("GetGroupMembers")
            .WithSummary("Everyone in a group")
            .WithDescription($"All members at once. {NotMember}")
            .ProducesErrors(ErrorCode.NotFound);

        groups.MapDelete("/{id:guid}/members/{userId}", RemoveAsync)
            .WithName("RemoveGroupMember")
            .WithSummary("Leave a group, or remove a person from my group")
            .WithDescription(
                "With my own ID I leave. When the owner leaves, the longest-standing member becomes the owner. When the last "
                + $"one leaves, the group is deleted. 403 NOT_ALLOWED: I am not the owner. {NotMember} Also when the other person is not a member.")
            .LimitCalls(CallLimits.GroupChanges)
            .ProducesErrors(ErrorCode.NotFound, ErrorCode.NotAllowed);

        groups.MapGet("/{id:guid}/invites", ListSentAsync)
            .WithName("GetGroupInvites")
            .WithSummary("Open invites of my group")
            .WithDescription($"All at once. 403 NOT_ALLOWED: I am not the owner. {NotMember}")
            .ProducesErrors(ErrorCode.NotFound, ErrorCode.NotAllowed);

        groups.MapPost("/{id:guid}/invites", InviteAsync)
            .WithName("InviteToGroup")
            .WithSummary("Invite people to my group")
            .WithDescription(
                "All or nothing. Returns all open invites. Members and people with an open invite are left out, so a repeat is "
                + "fine. 403 NOT_ALLOWED: I am not the owner, or I have no one to one chat with at least one of them. 409 "
                + $"GROUP_FULL: there are not enough places. {NotMember}")
            .LimitCalls(CallLimits.GroupChanges)
            .ProducesBodyErrors()
            .ProducesErrors(ErrorCode.NotFound, ErrorCode.NotAllowed, ErrorCode.GroupFull);
    }

    private static void MapMyInvites(RouteGroupBuilder invites)
    {
        invites.MapGet("", ListReceivedAsync)
            .WithName("GetMyGroupInvites")
            .WithSummary("Invites to groups that wait for my answer")
            .WithDescription($"Pages of {GetMyInvitesHandler.PageSize}, the newest first.")
            .ProducesErrors(ErrorCode.ValidationFailed);

        invites.MapPost("/{id:guid}/accept", AcceptAsync)
            .WithName("AcceptGroupInvite")
            .WithSummary("Join a group")
            .WithDescription(
                "Accepting again returns the same group while I am a member. 409 GROUP_FULL: the invite stays open. 409 "
                + "NO_LONGER_ACTIVE has the state of the invite. 404 NOT_FOUND: there is no such invite for me, or the group is deleted.")
            .ProducesErrors(ErrorCode.NotFound, ErrorCode.NoLongerActive, ErrorCode.GroupFull);

        invites.MapPost("/{id:guid}/decline", DeclineAsync)
            .WithName("DeclineGroupInvite")
            .WithSummary("Decline an invite to a group")
            .WithDescription("Nobody is told. Declining again changes nothing. 409 NO_LONGER_ACTIVE has the state of the invite.")
            .ProducesErrors(ErrorCode.NotFound, ErrorCode.NoLongerActive);
    }

    private static async Task<Results<Created<OpenedChat>, ProblemHttpResult>> CreateAsync(
        HttpContext context,
        CreateGroupRequest request,
        CreateGroupHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), request.ToCommand(), cancellationToken);
        return result.IsSuccess ? TypedResults.Created((string?)null, result.Value) : result.Failure.ToProblem(context);
    }

    private static async Task<Results<NoContent, ProblemHttpResult>> RenameAsync(
        HttpContext context,
        Guid id,
        RenameGroupRequest request,
        RenameGroupHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), id, request.Title, cancellationToken);
        return result.IsSuccess ? TypedResults.NoContent() : result.Failure.ToProblem(context);
    }

    private static async Task<Results<Ok<GroupMemberList>, ProblemHttpResult>> ListMembersAsync(
        HttpContext context,
        Guid id,
        GetGroupMembersHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), id, cancellationToken);
        return result.IsSuccess ? TypedResults.Ok(result.Value) : result.Failure.ToProblem(context);
    }

    private static async Task<Results<NoContent, ProblemHttpResult>> RemoveAsync(
        HttpContext context,
        Guid id,
        string userId,
        RemoveMemberHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), id, userId, cancellationToken);
        return result.IsSuccess ? TypedResults.NoContent() : result.Failure.ToProblem(context);
    }

    private static async Task<Results<Ok<SentInviteList>, ProblemHttpResult>> ListSentAsync(
        HttpContext context,
        Guid id,
        GetSentInvitesHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), id, cancellationToken);
        return result.IsSuccess ? TypedResults.Ok(result.Value) : result.Failure.ToProblem(context);
    }

    private static async Task<Results<Ok<SentInviteList>, ProblemHttpResult>> InviteAsync(
        HttpContext context,
        Guid id,
        InvitePeopleRequest request,
        InvitePeopleHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), id, request.InviteeIds ?? [], cancellationToken);
        return result.IsSuccess ? TypedResults.Ok(result.Value) : result.Failure.ToProblem(context);
    }

    private static async Task<Results<Ok<GroupInvitePage>, ProblemHttpResult>> ListReceivedAsync(
        HttpContext context,
        [AsParameters] InviteListRequest request,
        GetMyInvitesHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), request.Cursor ?? [], cancellationToken);
        return result.IsSuccess ? TypedResults.Ok(result.Value) : result.Failure.ToProblem(context);
    }

    private static async Task<Results<Ok<OpenedChat>, ProblemHttpResult>> AcceptAsync(
        HttpContext context,
        Guid id,
        AcceptInviteHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), id, cancellationToken);
        return result.IsSuccess ? TypedResults.Ok(result.Value) : result.Failure.ToProblem(context);
    }

    private static async Task<Results<NoContent, ProblemHttpResult>> DeclineAsync(
        HttpContext context,
        Guid id,
        DeclineInviteHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), id, cancellationToken);
        return result.IsSuccess ? TypedResults.NoContent() : result.Failure.ToProblem(context);
    }
}
