namespace DashStack.SocialChat.Api.OpenApi;

/// <summary>
/// The text of this query parameter is a whole number. It only describes the parameter in the OpenAPI document; the handler
/// checks the value.
/// </summary>
[AttributeUsage(AttributeTargets.Property)]
internal sealed class WholeNumberAttribute(long minimum) : Attribute
{
    public long Minimum { get; } = minimum;
}
