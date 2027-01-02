namespace DashStack.SocialChat.Api.Limits;

/// <summary>What one person can do. The reasons are in docs/scrum/backlog/chat.md §0.6.</summary>
internal sealed class LimitOptions
{
    public const string SectionName = "Limits";

    /// <summary>New requests in any 24 hours, counted in the database.</summary>
    public int RequestsPerDay { get; set; } = 10;

    /// <summary>Calls to send a request, also those that fail.</summary>
    public int RequestAttemptsPerMinute { get; set; } = 15;

    /// <summary>Every page is one search.</summary>
    public int SearchesPerMinute { get; set; } = 60;

    public int ProfileSavesPerMinute { get; set; } = 10;

    /// <summary>Calls to send a message in any 10 seconds, also those that fail after the text was checked.</summary>
    public int MessagesPerTenSeconds { get; set; } = 20;

    /// <summary>Members and people with an open invite together. An owner alone is not a group.</summary>
    public int PeoplePerGroup { get; set; } = 50;

    /// <summary>New groups in any 24 hours, counted in the database.</summary>
    public int GroupsPerDay { get; set; } = 5;

    /// <summary>Invites to groups in any 24 hours, counted in the database.</summary>
    public int GroupInvitesPerDay { get; set; } = 30;

    /// <summary>Calls to create, rename or leave a group, to invite and to remove people, also those that fail.</summary>
    public int GroupChangesPerMinute { get; set; } = 15;

    public bool IsValid() =>
        RequestsPerDay > 0 && RequestAttemptsPerMinute > 0 && SearchesPerMinute > 0 && ProfileSavesPerMinute > 0
        && MessagesPerTenSeconds > 0 && PeoplePerGroup > 1 && GroupsPerDay > 0 && GroupInvitesPerDay > 0 && GroupChangesPerMinute > 0;
}
