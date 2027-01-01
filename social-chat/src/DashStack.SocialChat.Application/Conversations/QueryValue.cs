using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Application.Conversations;

/// <summary>Reads an optional parameter of the address, which can be repeated there.</summary>
internal static class QueryValue
{
    /// <summary>Returns null without an error when the parameter is missing or empty.</summary>
    public static string? Single(IReadOnlyList<string?> values, out FieldErrorReason? error)
    {
        error = values.Count > 1 ? FieldErrorReason.TooMany : null;
        return values is [{ } text] && !string.IsNullOrWhiteSpace(text) ? text : null;
    }

    public static IEnumerable<FieldError> Named(string field, FieldErrorReason? reason) =>
        reason is null ? [] : [new FieldError(field, reason.Value)];
}
