namespace DashStack.SocialChat.Api.Errors;

/// <summary>Values of <c>code</c> in an error response, from the list in docs/scrum/backlog/chat.md §0.6.</summary>
internal static class ErrorCodes
{
    public const string Unauthenticated = "UNAUTHENTICATED";
    public const string NotAllowed = "NOT_ALLOWED";
    public const string NotFound = "NOT_FOUND";

    /// <summary>Adds the code to an error that has only a status, such as a rejected token or an unknown path.</summary>
    public static void AddTo(ProblemDetailsContext context)
    {
        var code = context.ProblemDetails.Status switch
        {
            StatusCodes.Status401Unauthorized => Unauthenticated,
            StatusCodes.Status403Forbidden => NotAllowed,
            StatusCodes.Status404NotFound => NotFound,
            _ => null,
        };

        if (code is not null)
        {
            context.ProblemDetails.Extensions.TryAdd("code", code);
        }
    }
}
