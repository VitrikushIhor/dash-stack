namespace DashStack.SocialChat.Domain.Errors;

/// <summary>What is wrong with one field. Holds no value, so it is safe in a log.</summary>
/// <param name="Field">Property name of the input, such as <c>DisplayName</c>. The API writes it in camelCase.</param>
/// <param name="Reason">The first rule that the field breaks.</param>
public sealed record FieldError(string Field, FieldErrorReason Reason);

/// <summary>
/// Why a field is wrong. REQUIRED: missing or empty. TOO_SHORT: too little text. TOO_LONG: too much text. TOO_MANY: too
/// many items. DUPLICATE: the same item twice. NOT_SUPPORTED: not in the fixed list, a wrong format, or not possible together with the other fields.
/// SAME_AS_NATIVE: the learned language is also a native one.
/// </summary>
public enum FieldErrorReason
{
    Required,
    TooShort,
    TooLong,
    TooMany,
    Duplicate,
    NotSupported,
    SameAsNative,
}
