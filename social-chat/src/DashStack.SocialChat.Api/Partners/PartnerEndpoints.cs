using DashStack.SocialChat.Api.Authentication;
using DashStack.SocialChat.Api.Errors;
using DashStack.SocialChat.Api.Limits;
using DashStack.SocialChat.Application.Partners;
using DashStack.SocialChat.Domain.Errors;
using Microsoft.AspNetCore.Http.HttpResults;

namespace DashStack.SocialChat.Api.Partners;

internal static class PartnerEndpoints
{
    public static void AddPartners(this IServiceCollection services)
    {
        services.AddScoped<SearchPartnersHandler>();
        services.AddScoped<GetPartnerHandler>();
    }

    public static void MapPartnerEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var partners = endpoints.MapGroup("/v1/partners")
            .WithTags("Partners")
            .ProducesErrors(ErrorCode.Unauthenticated, ErrorCode.InternalError);

        partners.MapGet("", SearchAsync)
            .WithName("SearchPartners")
            .WithSummary("Find conversation partners")
            .WithDescription(
                $"Pages of {SearchPartnersHandler.PageSize}: mutual matches first, then more shared interests, then later activity. People I already have a one to one chat with are left out. "
                + "Without a profile of my own the answer is 404 with the code PROFILE_REQUIRED.")
            .LimitCalls(CallLimits.Searches)
            .ProducesErrors(ErrorCode.ValidationFailed, ErrorCode.ProfileRequired);

        partners.MapGet("/{userId}", GetAsync)
            .WithName("GetPartner")
            .WithSummary("Public profile of another person")
            .WithDescription(
                "404 with the code NOT_FOUND for a hidden profile, a person without one, an unknown ID and my own ID. A hidden profile is "
                + "shown when we have a chat or one of us sent the other a request in the last 30 days; "
                + "404 with the code PROFILE_REQUIRED without a profile of my own.")
            .ProducesErrors(ErrorCode.NotFound);
    }

    private static async Task<Results<Ok<PartnerPage>, ProblemHttpResult>> SearchAsync(
        HttpContext context,
        [AsParameters] PartnerSearchRequest request,
        SearchPartnersHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), request.ToQuery(), cancellationToken);
        return result.IsSuccess ? TypedResults.Ok(result.Value) : result.Failure.ToProblem(context);
    }

    private static async Task<Results<Ok<Partner>, ProblemHttpResult>> GetAsync(
        HttpContext context,
        string userId,
        GetPartnerHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), userId, cancellationToken);
        return result.IsSuccess ? TypedResults.Ok(result.Value) : result.Failure.ToProblem(context);
    }
}
