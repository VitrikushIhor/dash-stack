using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.UnitTests;

public sealed class EnumCodeTests
{
    [Fact]
    public void Code_is_upper_snake_case()
    {
        Assert.Equal("SAME_AS_NATIVE", EnumCode.Of(FieldErrorReason.SameAsNative));
        Assert.Equal(FieldErrorReason.SameAsNative, EnumCode.Parse<FieldErrorReason>("SAME_AS_NATIVE"));
        Assert.Equal(["A1", "A2", "B1", "B2", "C1", "C2"], EnumCode.All<CefrLevel>());
    }

    [Theory]
    [InlineData(null)]
    [InlineData("0")]
    [InlineData("a1")]
    [InlineData("A1, A2")]
    public void Anything_but_an_exact_code_is_unknown(string? code)
    {
        Assert.False(EnumCode.TryParse<CefrLevel>(code, out _));
        Assert.Throws<ArgumentException>(() => EnumCode.Parse<CefrLevel>(code));
    }
}
