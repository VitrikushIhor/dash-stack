namespace DashStack.SocialChat.Domain.Groups;

/// <summary>How many people a group can have, and how many groups and invites one person can make in any 24 hours.</summary>
/// <param name="PeoplePerGroup">Members and people with an open invite together.</param>
/// <param name="GroupsPerDay">New groups of one person, also those that do not exist any more.</param>
/// <param name="InvitesPerDay">Invites that one person sent, whatever happened to them later.</param>
public sealed record GroupLimits(int PeoplePerGroup, int GroupsPerDay, int InvitesPerDay)
{
    /// <summary>More people in one call never work, on no day and in no group.</summary>
    public int InvitesPerCall => Math.Min(InvitesPerDay, PeoplePerGroup - 1);

    public int PerDay(GroupAction action) => action == GroupAction.Create ? GroupsPerDay : InvitesPerDay;
}

/// <summary>What the limits of a day count.</summary>
public enum GroupAction
{
    /// <summary>A new group.</summary>
    Create,

    /// <summary>An invite to one person, also one that is sent together with a new group.</summary>
    Invite,
}
