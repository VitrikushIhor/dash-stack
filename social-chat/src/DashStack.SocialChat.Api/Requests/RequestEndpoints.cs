using DashStack.SocialChat.Api.Authentication;
using DashStack.SocialChat.Api.Errors;
using DashStack.SocialChat.Api.Limits;
using DashStack.SocialChat.Application.Requests;
using DashStack.SocialChat.Domain.Errors;
using Microsoft.AspNetCore.Http.HttpResults;

namespace DashStack.SocialChat.Api.Requests;

internal static class RequestEndpoints
{
    public static void AddRequests(this IServiceCollection services)
    {
        services.AddScoped<SendRequestHandler>();
        services.AddScoped<GetRequestsHandler>();
        services.AddScoped<AcceptRequestHandler>();
        services.AddScoped<DeclineRequestHandler>();
        services.AddScoped<CancelRequestHandler>();
        services.AddScoped<GetCountersHandler>();
        services.AddSingleton<IRequestEvents, HubRequestEvents>();
    }

    public static void MapRequestEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var requests = endpoints.MapGroup("/v1/requests")
            .WithTags("Requests")
            .ProducesErrors(ErrorCode.Unauthenticated, ErrorCode.InternalError);

        requests.MapPost("", SendAsync)
            .WithName("SendRequest")
            .WithSummary("Ask another person for a chat")
            .WithDescription(
                "409 ALREADY_PENDING: there is an open request between us, and box says who sent it. 403 NOT_ALLOWED: we already "
                + "have a chat, or I sent this person a request less than 30 days ago. 404 NOT_FOUND: nobody visible has this ID. "
                + "404 PROFILE_REQUIRED: I have no profile. 429 RATE_LIMITED: I have sent too many requests in the last "
                + "24 hours or tried too often in the last minute, and nextAttemptAt says when I can try again.")
            .LimitCalls(CallLimits.RequestAttempts)
            .ProducesBodyErrors()
            .ProducesErrors(ErrorCode.ProfileRequired, ErrorCode.NotFound, ErrorCode.NotAllowed, ErrorCode.AlreadyPending);

        requests.MapGet("", ListAsync)
            .WithName("GetRequests")
            .WithSummary("My open requests")
            .WithDescription($"Pages of {GetRequestsHandler.PageSize}, the newest first. Accepted, cancelled and expired requests are not in the list.")
            .ProducesErrors(ErrorCode.ValidationFailed);

        requests.MapPost("/{id:guid}/accept", AcceptAsync)
            .WithName("AcceptRequest")
            .WithSummary("Accept a received request and open the chat")
            .WithDescription("Accepting again returns the same chat. 409 NO_LONGER_ACTIVE has the state of the request.")
            .ProducesErrors(ErrorCode.NotFound, ErrorCode.NotAllowed, ErrorCode.NoLongerActive);

        requests.MapPost("/{id:guid}/decline", DeclineAsync)
            .WithName("DeclineRequest")
            .WithSummary("Decline a received request")
            .WithDescription("The sender is not told. Declining again changes nothing. 409 NO_LONGER_ACTIVE has the state of the request.")
            .ProducesErrors(ErrorCode.NotFound, ErrorCode.NotAllowed, ErrorCode.NoLongerActive);

        requests.MapPost("/{id:guid}/cancel", CancelAsync)
            .WithName("CancelRequest")
            .WithSummary("Cancel a request that I sent")
            .WithDescription("Cancelling again changes nothing. 409 NO_LONGER_ACTIVE has the state of the request.")
            .ProducesErrors(ErrorCode.NotFound, ErrorCode.NotAllowed, ErrorCode.NoLongerActive);

        endpoints.MapGet("/v1/me/counters", CountAsync)
            .WithTags("Counters")
            .WithName("GetMyCounters")
            .WithSummary("Numbers that show what waits for me")
            .ProducesErrors(ErrorCode.Unauthenticated, ErrorCode.InternalError);
    }

    private static async Task<Results<Created<RequestView>, ProblemHttpResult>> SendAsync(
        HttpContext context,
        SendChatRequest request,
        SendRequestHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), request.ToDraft(), cancellationToken);
        return result.IsSuccess ? TypedResults.Created((string?)null, result.Value) : result.Failure.ToProblem(context);
    }

    private static async Task<Results<Ok<RequestPage>, ProblemHttpResult>> ListAsync(
        HttpContext context,
        [AsParameters] RequestListRequest request,
        GetRequestsHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), request.ToQuery(), cancellationToken);
        return result.IsSuccess ? TypedResults.Ok(result.Value) : result.Failure.ToProblem(context);
    }

    private static async Task<Results<Ok<OpenedChat>, ProblemHttpResult>> AcceptAsync(
        HttpContext context,
        Guid id,
        AcceptRequestHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), id, cancellationToken);
        return result.IsSuccess ? TypedResults.Ok(result.Value) : result.Failure.ToProblem(context);
    }

    private static async Task<Results<NoContent, ProblemHttpResult>> DeclineAsync(
        HttpContext context,
        Guid id,
        DeclineRequestHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), id, cancellationToken);
        return result.IsSuccess ? TypedResults.NoContent() : result.Failure.ToProblem(context);
    }

    private static async Task<Results<NoContent, ProblemHttpResult>> CancelAsync(
        HttpContext context,
        Guid id,
        CancelRequestHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), id, cancellationToken);
        return result.IsSuccess ? TypedResults.NoContent() : result.Failure.ToProblem(context);
    }

    private static async Task<Ok<Counters>> CountAsync(HttpContext context, GetCountersHandler handler, CancellationToken cancellationToken) =>
        TypedResults.Ok(await handler.HandleAsync(context.User.GetCurrentUser(), cancellationToken));
}
