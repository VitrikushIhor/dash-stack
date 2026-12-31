namespace DashStack.SocialChat.Domain.Errors;

/// <summary>An expected failure.</summary>
/// <param name="Code">What the client reacts to.</param>
/// <param name="Fields">Every wrong field; only for <see cref="ErrorCode.ValidationFailed"/>.</param>
public sealed record Failure(ErrorCode Code, IReadOnlyList<FieldError> Fields)
{
    public Failure(ErrorCode code)
        : this(code, [])
    {
    }
}
