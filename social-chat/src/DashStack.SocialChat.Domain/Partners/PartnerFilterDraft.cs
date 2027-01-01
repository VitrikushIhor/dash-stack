namespace DashStack.SocialChat.Domain.Partners;

/// <summary>
/// The filters as they came, before any check: all values of each one, because an address can repeat a parameter.
/// <see cref="PartnerFilter.Create"/> accepts one value.
/// </summary>
public sealed record PartnerFilterDraft
{
    public IReadOnlyList<string?> Speakers { get; init; } = [];

    public IReadOnlyList<string?> Language { get; init; } = [];

    public IReadOnlyList<string?> Level { get; init; } = [];

    public IReadOnlyList<string?> Interest { get; init; } = [];
}
