using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Text;

namespace DashStack.SocialChat.Domain.Groups;

/// <summary>The name of a group. Everyone who is invited sees it.</summary>
public static class GroupTitle
{
    public const int MinLength = 3;
    public const int MaxLength = 60;

    /// <summary>Returns the name without spaces around it, also when it has an error.</summary>
    public static string Read(string? text, out FieldErrorReason? error)
    {
        var title = text?.Trim() ?? "";
        error = Check(title);
        return title;
    }

    private static FieldErrorReason? Check(string title)
    {
        if (!UserText.IsVisible(title))
        {
            return FieldErrorReason.Required;
        }

        return UserText.Length(title) < MinLength ? FieldErrorReason.TooShort : UserText.CheckLine(title, MaxLength);
    }
}
