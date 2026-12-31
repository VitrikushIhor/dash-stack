using DashStack.SocialChat.Domain;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DashStack.SocialChat.Infrastructure.Persistence;

internal static class EnumCodeConversion
{
    /// <summary>Stores an enum as the same UPPER_SNAKE_CASE code that the API uses.</summary>
    public static PropertyBuilder<TEnum> HasEnumCode<TEnum>(this PropertyBuilder<TEnum> property)
        where TEnum : struct, Enum => property.HasConversion(value => EnumCode.Of(value), code => EnumCode.Parse<TEnum>(code));

    /// <inheritdoc cref="HasEnumCode{TEnum}(PropertyBuilder{TEnum})"/>
    public static PropertyBuilder<TEnum?> HasEnumCode<TEnum>(this PropertyBuilder<TEnum?> property)
        where TEnum : struct, Enum => property.HasConversion(value => EnumCode.Of(value!.Value), code => EnumCode.Parse<TEnum>(code));
}
