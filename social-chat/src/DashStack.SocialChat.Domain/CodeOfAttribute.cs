using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.Domain;

/// <summary>
/// The text, or each text in the list, is a code of <paramref name="list"/>: an enum or <see cref="Languages"/>. It only
/// describes the property; the OpenAPI document then shows the allowed values.
/// </summary>
[AttributeUsage(AttributeTargets.Property)]
public sealed class CodeOfAttribute(Type list) : Attribute
{
    public Type List { get; } = list;
}
