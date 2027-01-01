using DashStack.SocialChat.Api.Authentication;
using DashStack.SocialChat.Api.Errors;
using DashStack.SocialChat.Api.Limits;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Domain.Errors;
using Microsoft.AspNetCore.Http.HttpResults;

namespace DashStack.SocialChat.Api.Profiles;

internal static class ProfileEndpoints
{
    public static void AddProfiles(this IServiceCollection services)
    {
        services.AddScoped<GetMyProfileHandler>();
        services.AddScoped<SaveMyProfileHandler>();
    }

    public static void MapProfileEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var profile = endpoints.MapGroup("/v1/me/profile")
            .WithTags("Profiles")
            .ProducesErrors(ErrorCode.Unauthenticated, ErrorCode.InternalError);

        profile.MapGet("", GetAsync)
            .WithName("GetMyProfile")
            .WithSummary("My language profile")
            .WithDescription("Without a profile the answer is 404 with the code PROFILE_REQUIRED.")
            .ProducesErrors(ErrorCode.ProfileRequired);

        profile.MapPut("", SaveAsync)
            .WithName("SaveMyProfile")
            .WithSummary("Create or replace my language profile")
            .WithDescription("Replaces the whole profile: an optional field that is missing becomes empty.")
            .LimitCalls(CallLimits.ProfileSaves)
            .ProducesBodyErrors();
    }

    private static async Task<Results<Ok<MyProfile>, ProblemHttpResult>> GetAsync(
        HttpContext context,
        GetMyProfileHandler handler,
        CancellationToken cancellationToken) =>
        ToResponse(context, await handler.HandleAsync(context.User.GetCurrentUser(), cancellationToken));

    private static async Task<Results<Ok<MyProfile>, ProblemHttpResult>> SaveAsync(
        HttpContext context,
        ProfileRequest request,
        SaveMyProfileHandler handler,
        CancellationToken cancellationToken) =>
        ToResponse(context, await handler.HandleAsync(context.User.GetCurrentUser(), request.ToDraft(), cancellationToken));

    private static Results<Ok<MyProfile>, ProblemHttpResult> ToResponse(HttpContext context, Result<MyProfile> result) =>
        result.IsSuccess ? TypedResults.Ok(result.Value) : result.Failure.ToProblem(context);
}
