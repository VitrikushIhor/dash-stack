using System.Globalization;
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
    private const string StateKey = "state";
    private const string BoxKey = "box";
    private const string NextAttemptAtKey = "nextAttemptAt";
    private const string LimitedActionKey = "limitedAction";

    public static void AddErrorResponses(this IServiceCollection services)
    {
        services.AddProblemDetails(options => options.CustomizeProblemDetails = AddCode);
        // Development would turn an unreadable body into an exception with a stack trace.
        services.Configure<RouteHandlerOptions>(options => options.ThrowOnBadRequest = false);
    }

    public static ProblemHttpResult ToProblem(this Failure failure, HttpContext context)
    {
        var extensions = new Dictionary<string, object?> { [CodeKey] = failure.Code };
        if (failure.Code == ErrorCode.ValidationFailed)
        {
            extensions[ErrorsKey] = failure.DescribeFields();
        }

        if (failure.Status is { } status)
        {
            extensions[StateKey] = status;
        }

        if (failure.Box is { } box)
        {
            extensions[BoxKey] = box;
        }

        if (failure.LimitedAction is { } action)
        {
            extensions[LimitedActionKey] = action;
        }

        if (failure.RoundNextAttempt() is { } nextAttemptAt)
        {
            var wait = nextAttemptAt - context.RequestServices.GetRequiredService<TimeProvider>().GetUtcNow();
            extensions[NextAttemptAtKey] = nextAttemptAt;
            context.Response.Headers.RetryAfter = Math.Max(0, (long)Math.Ceiling(wait.TotalSeconds)).ToString(CultureInfo.InvariantCulture);
        }

        return TypedResults.Problem(statusCode: StatusOf(failure.Code), type: TypeOf(failure.Code), extensions: extensions);
    }

    /// <summary>Every wrong field with its name as in the request.</summary>
    public static FieldErrorResponse[] DescribeFields(this Failure failure) =>
        [.. failure.Fields.Select(field => new FieldErrorResponse(JsonNamingPolicy.CamelCase.ConvertName(field.Field), field.Reason))];

    /// <summary>A browser has no smaller unit than a millisecond. Without rounding up it would try too early.</summary>
    public static DateTimeOffset? RoundNextAttempt(this Failure failure) =>
        failure.NextAttemptAt is { } next ? RoundUp(next, TimeSpan.FromMilliseconds(1)) : null;

    /// <summary>Describes the errors of an endpoint or a group in the OpenAPI document.</summary>
    public static TBuilder ProducesErrors<TBuilder>(this TBuilder builder, params ErrorCode[] codes)
        where TBuilder : IEndpointConventionBuilder
    {
        foreach (var status in codes.Select(StatusOf).Distinct())
        {
            builder.ProducesError(status);
        }

        return builder;
    }

    /// <summary>For an endpoint with a JSON body: wrong fields, a body that is too large, and a body that is not JSON.</summary>
    public static TBuilder ProducesBodyErrors<TBuilder>(this TBuilder builder)
        where TBuilder : IEndpointConventionBuilder => builder
            .ProducesError(StatusCodes.Status400BadRequest)
            .ProducesError(StatusCodes.Status413PayloadTooLarge)
            .ProducesError(StatusCodes.Status415UnsupportedMediaType);

    private static TBuilder ProducesError<TBuilder>(this TBuilder builder, int status)
        where TBuilder : IEndpointConventionBuilder =>
        builder.WithMetadata(new ProducesResponseTypeMetadata(status, typeof(ErrorResponse), [ContentType]));

    // The framework has an address for every other status.
    private static string? TypeOf(ErrorCode code) =>
        code == ErrorCode.RateLimited ? "https://tools.ietf.org/html/rfc6585#section-4" : null;

    private static DateTimeOffset RoundUp(DateTimeOffset time, TimeSpan unit) =>
        time.Ticks % unit.Ticks is var rest && rest > 0 ? time.AddTicks(unit.Ticks - rest) : time;

    private static int StatusOf(ErrorCode code) => code switch
    {
        ErrorCode.Unauthenticated => StatusCodes.Status401Unauthorized,
        ErrorCode.ValidationFailed => StatusCodes.Status400BadRequest,
        ErrorCode.ProfileRequired or ErrorCode.NotFound => StatusCodes.Status404NotFound,
        ErrorCode.NotAllowed => StatusCodes.Status403Forbidden,
        ErrorCode.AlreadyPending or ErrorCode.NoLongerActive or ErrorCode.GroupFull => StatusCodes.Status409Conflict,
        ErrorCode.RateLimited => StatusCodes.Status429TooManyRequests,
        ErrorCode.InternalError => StatusCodes.Status500InternalServerError,
        _ => throw new ArgumentOutOfRangeException(nameof(code), code, "The code has no status."),
    };

    // For an error that has only a status, such as a rejected token, an unknown path or an unreadable body. Every status
    // gets a code: what remains of 4xx says that the request cannot be read.
    private static void AddCode(ProblemDetailsContext context)
    {
        var code = context.ProblemDetails.Status switch
        {
            StatusCodes.Status401Unauthorized => ErrorCode.Unauthenticated,
            StatusCodes.Status403Forbidden => ErrorCode.NotAllowed,
            StatusCodes.Status404NotFound or StatusCodes.Status405MethodNotAllowed => ErrorCode.NotFound,
            >= StatusCodes.Status500InternalServerError => ErrorCode.InternalError,
            _ => ErrorCode.ValidationFailed,
        };

        if (context.ProblemDetails.Extensions.TryAdd(CodeKey, code) && code == ErrorCode.ValidationFailed)
        {
            context.ProblemDetails.Extensions[ErrorsKey] = Array.Empty<FieldErrorResponse>();
        }
    }
}
