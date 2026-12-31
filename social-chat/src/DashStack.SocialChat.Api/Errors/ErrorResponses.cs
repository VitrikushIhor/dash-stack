using System.Text.Json;
using DashStack.SocialChat.Domain.Errors;
using Microsoft.AspNetCore.Http.HttpResults;

namespace DashStack.SocialChat.Api.Errors;

/// <summary>Maps failures to <c>application/problem+json</c> with a <c>code</c>, see <see cref="ErrorResponse"/>.</summary>
internal static class ErrorResponses
{
    private const string ContentType = "application/problem+json";
    private const string CodeKey = "code";
    private const string ErrorsKey = "errors";

    public static void AddErrorResponses(this IServiceCollection services)
    {
        services.AddProblemDetails(options => options.CustomizeProblemDetails = AddCode);
        // Development would turn an unreadable body into an exception with a stack trace.
        services.Configure<RouteHandlerOptions>(options => options.ThrowOnBadRequest = false);
    }

    public static ProblemHttpResult ToProblem(this Failure failure)
    {
        var extensions = new Dictionary<string, object?> { [CodeKey] = failure.Code };
        if (failure.Code == ErrorCode.ValidationFailed)
        {
            extensions[ErrorsKey] = failure.Fields
                .Select(field => new FieldErrorResponse(JsonNamingPolicy.CamelCase.ConvertName(field.Field), field.Reason))
                .ToArray();
        }

        return TypedResults.Problem(statusCode: StatusOf(failure.Code), extensions: extensions);
    }

    /// <summary>Describes the errors of an endpoint or a group in the OpenAPI document.</summary>
    public static TBuilder ProducesErrors<TBuilder>(this TBuilder builder, params ErrorCode[] codes)
        where TBuilder : IEndpointConventionBuilder
    {
        foreach (var status in codes.Select(StatusOf).Distinct())
        {
            builder.WithMetadata(new ProducesResponseTypeMetadata(status, typeof(ErrorResponse), [ContentType]));
        }

        return builder;
    }

    private static int StatusOf(ErrorCode code) => code switch
    {
        ErrorCode.Unauthenticated => StatusCodes.Status401Unauthorized,
        ErrorCode.ValidationFailed => StatusCodes.Status400BadRequest,
        ErrorCode.ProfileRequired or ErrorCode.NotFound => StatusCodes.Status404NotFound,
        ErrorCode.NotAllowed => StatusCodes.Status403Forbidden,
        _ => throw new ArgumentOutOfRangeException(nameof(code), code, "The code has no status."),
    };

    // For an error that has only a status, such as a rejected token, an unknown path or an unreadable body.
    private static void AddCode(ProblemDetailsContext context)
    {
        ErrorCode? code = context.ProblemDetails.Status switch
        {
            StatusCodes.Status400BadRequest => ErrorCode.ValidationFailed,
            StatusCodes.Status401Unauthorized => ErrorCode.Unauthenticated,
            StatusCodes.Status403Forbidden => ErrorCode.NotAllowed,
            StatusCodes.Status404NotFound => ErrorCode.NotFound,
            _ => null,
        };

        if (code is not null && context.ProblemDetails.Extensions.TryAdd(CodeKey, code) && code == ErrorCode.ValidationFailed)
        {
            context.ProblemDetails.Extensions[ErrorsKey] = Array.Empty<FieldErrorResponse>();
        }
    }
}
