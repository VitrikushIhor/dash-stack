namespace DashStack.SocialChat.Application.Partners;

/// <summary>A part of the search result.</summary>
/// <param name="Items">The best partners first.</param>
/// <param name="NextCursor">Send it as <c>cursor</c> with the same filters to get the next page. Null on the last page.</param>
public sealed record PartnerPage(IReadOnlyList<Partner> Items, string? NextCursor);
