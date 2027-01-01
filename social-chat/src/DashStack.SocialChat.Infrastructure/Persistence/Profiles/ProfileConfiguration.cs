using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Profiles;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DashStack.SocialChat.Infrastructure.Persistence.Profiles;

/// <summary>
/// The rules of <see cref="Profile"/> as constraints. Positions also limit the number of rows per person. Not here:
/// which characters a text may have, and that a profile has at least one native and one learned language, because a check
/// sees a single row.
/// </summary>
internal sealed class ProfileConfiguration :
    IEntityTypeConfiguration<ProfileRow>,
    IEntityTypeConfiguration<ProfileLanguageRow>,
    IEntityTypeConfiguration<ProfileInterestRow>
{
    public void Configure(EntityTypeBuilder<ProfileRow> builder)
    {
        builder.ToTable("profiles", table =>
        {
            table.HasCheckConstraint("ck_profiles_user_id", "user_id <> ''");
            table.HasCheckConstraint(
                "ck_profiles_display_name",
                $"char_length(display_name) BETWEEN 1 AND {Profile.MaxDisplayNameLength} AND display_name = btrim(display_name)");
            table.HasCheckConstraint(
                "ck_profiles_about",
                $"char_length(about) BETWEEN 1 AND {Profile.MaxAboutLength} AND about = btrim(about)");
            table.HasCheckConstraint("ck_profiles_avatar_key", $"avatar_key ~ '{AvatarKey.Pattern}'");
            table.HasCheckConstraint("ck_profiles_time_zone", $"time_zone ~ '{TimeZoneName.Pattern}'");
        });
        builder.HasKey(profile => profile.UserId);
        builder.HasMany(profile => profile.Languages).WithOne().HasForeignKey(language => language.UserId);
        builder.HasMany(profile => profile.Interests).WithOne().HasForeignKey(interest => interest.UserId);
    }

    public void Configure(EntityTypeBuilder<ProfileLanguageRow> builder)
    {
        builder.ToTable("profile_languages", table =>
        {
            table.HasCheckConstraint("ck_profile_languages_language", $"language IN ({Quote(Languages.All)})");
            table.HasCheckConstraint(
                "ck_profile_languages_kind",
                $"""
                (kind = 'NATIVE' AND level IS NULL AND position BETWEEN 1 AND {Profile.MaxNativeLanguages})
                OR (kind = 'LEARNING' AND level IS NOT NULL AND position = 1)
                """);
            table.HasCheckConstraint("ck_profile_languages_level", $"level IN ({Quote(EnumCode.All<CefrLevel>())})");
        });
        builder.HasKey(language => new { language.UserId, language.Language });
        builder.HasIndex(language => new { language.UserId, language.Kind, language.Position }).IsUnique();
        // For partner search: who speaks or learns a language, also at a level.
        builder.HasIndex(language => new { language.Language, language.Kind, language.Level, language.UserId });
        builder.Property(language => language.Kind).HasEnumCode();
        builder.Property(language => language.Level).HasEnumCode();
    }

    public void Configure(EntityTypeBuilder<ProfileInterestRow> builder)
    {
        builder.ToTable("profile_interests", table =>
        {
            table.HasCheckConstraint("ck_profile_interests_interest", $"interest IN ({Quote(EnumCode.All<Interest>())})");
            table.HasCheckConstraint("ck_profile_interests_position", $"position BETWEEN 1 AND {Profile.MaxInterests}");
        });
        builder.HasKey(interest => new { interest.UserId, interest.Interest });
        builder.HasIndex(interest => new { interest.UserId, interest.Position }).IsUnique();
        // For partner search: who has an interest.
        builder.HasIndex(interest => new { interest.Interest, interest.UserId });
        builder.Property(interest => interest.Interest).HasEnumCode();
    }

    private static string Quote(IEnumerable<string> codes) => string.Join(", ", codes.Select(code => $"'{code}'"));
}
