using DashStack.SocialChat.Domain.Errors;

namespace DashStack.SocialChat.Domain.Groups;

/// <summary>The people that an owner wants to invite, before it is known whether they are allowed.</summary>
public static class InviteeList
{
    public static FieldErrorReason? Check(IReadOnlyList<string?> userIds, string ownerId, GroupLimits limits)
    {
        if (userIds.Count == 0 || userIds.Any(string.IsNullOrWhiteSpace))
        {
            return FieldErrorReason.Required;
        }

        if (userIds.Count > limits.InvitesPerCall)
        {
            return FieldErrorReason.TooMany;
        }

        // PostgreSQL cannot store a NUL character, and no ID has any control character.
        if (userIds.Any(id => id == ownerId || id!.Any(char.IsControl)))
        {
            return FieldErrorReason.NotSupported;
        }

        return userIds.Distinct(StringComparer.Ordinal).Count() == userIds.Count ? null : FieldErrorReason.Duplicate;
    }
}
