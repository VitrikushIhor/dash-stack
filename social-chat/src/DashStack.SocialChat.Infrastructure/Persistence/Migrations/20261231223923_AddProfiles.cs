using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DashStack.SocialChat.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddProfiles : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "profiles",
                columns: table => new
                {
                    user_id = table.Column<string>(type: "text", nullable: false),
                    display_name = table.Column<string>(type: "text", nullable: false),
                    avatar_key = table.Column<string>(type: "text", nullable: true),
                    about = table.Column<string>(type: "text", nullable: true),
                    time_zone = table.Column<string>(type: "text", nullable: true),
                    is_discoverable = table.Column<bool>(type: "boolean", nullable: false),
                    shows_presence = table.Column<bool>(type: "boolean", nullable: false),
                    last_active_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_profiles", x => x.user_id);
                    table.CheckConstraint("ck_profiles_about", "char_length(about) BETWEEN 1 AND 300 AND about = btrim(about)");
                    table.CheckConstraint("ck_profiles_avatar_key", "avatar_key ~ '^(images|avatars)/[A-Za-z0-9_-]{1,100}[.][a-z0-9]{1,10}$'");
                    table.CheckConstraint("ck_profiles_display_name", "char_length(display_name) BETWEEN 1 AND 80 AND display_name = btrim(display_name)");
                    table.CheckConstraint("ck_profiles_time_zone", "time_zone ~ '^(UTC|(Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Etc|Europe|Indian|Pacific)(/[A-Za-z0-9_+-]{1,40}){1,2})$'");
                    table.CheckConstraint("ck_profiles_user_id", "user_id <> ''");
                });

            migrationBuilder.CreateTable(
                name: "profile_interests",
                columns: table => new
                {
                    user_id = table.Column<string>(type: "text", nullable: false),
                    interest = table.Column<string>(type: "text", nullable: false),
                    position = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_profile_interests", x => new { x.user_id, x.interest });
                    table.CheckConstraint("ck_profile_interests_interest", "interest IN ('ANIMALS', 'ART', 'BOOKS', 'COOKING', 'CULTURE', 'FAMILY', 'FASHION', 'FILMS', 'GAMES', 'HEALTH', 'HISTORY', 'MUSIC', 'NATURE', 'PHOTOGRAPHY', 'SCIENCE', 'SPORT', 'TECHNOLOGY', 'THEATRE', 'TRAVEL', 'WORK')");
                    table.CheckConstraint("ck_profile_interests_position", "position BETWEEN 1 AND 8");
                    table.ForeignKey(
                        name: "fk_profile_interests_profiles_user_id",
                        column: x => x.user_id,
                        principalTable: "profiles",
                        principalColumn: "user_id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "profile_languages",
                columns: table => new
                {
                    user_id = table.Column<string>(type: "text", nullable: false),
                    language = table.Column<string>(type: "text", nullable: false),
                    kind = table.Column<string>(type: "text", nullable: false),
                    position = table.Column<int>(type: "integer", nullable: false),
                    level = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_profile_languages", x => new { x.user_id, x.language });
                    table.CheckConstraint("ck_profile_languages_kind", "(kind = 'NATIVE' AND level IS NULL AND position BETWEEN 1 AND 3)\nOR (kind = 'LEARNING' AND level IS NOT NULL AND position = 1)");
                    table.CheckConstraint("ck_profile_languages_language", "language IN ('aa', 'ab', 'ae', 'af', 'ak', 'am', 'an', 'ar', 'as', 'av', 'ay', 'az', 'ba', 'be', 'bg', 'bi', 'bm', 'bn', 'bo', 'br', 'bs', 'ca', 'ce', 'ch', 'co', 'cr', 'cs', 'cu', 'cv', 'cy', 'da', 'de', 'dv', 'dz', 'ee', 'el', 'en', 'eo', 'es', 'et', 'eu', 'fa', 'ff', 'fi', 'fj', 'fo', 'fr', 'fy', 'ga', 'gd', 'gl', 'gn', 'gu', 'gv', 'ha', 'he', 'hi', 'ho', 'hr', 'ht', 'hu', 'hy', 'hz', 'ia', 'id', 'ie', 'ig', 'ii', 'ik', 'io', 'is', 'it', 'iu', 'ja', 'jv', 'ka', 'kg', 'ki', 'kj', 'kk', 'kl', 'km', 'kn', 'ko', 'kr', 'ks', 'ku', 'kv', 'kw', 'ky', 'la', 'lb', 'lg', 'li', 'ln', 'lo', 'lt', 'lu', 'lv', 'mg', 'mh', 'mi', 'mk', 'ml', 'mn', 'mr', 'ms', 'mt', 'my', 'na', 'nb', 'nd', 'ne', 'ng', 'nl', 'nn', 'no', 'nr', 'nv', 'ny', 'oc', 'oj', 'om', 'or', 'os', 'pa', 'pi', 'pl', 'ps', 'pt', 'qu', 'rm', 'rn', 'ro', 'ru', 'rw', 'sa', 'sc', 'sd', 'se', 'sg', 'si', 'sk', 'sl', 'sm', 'sn', 'so', 'sq', 'sr', 'ss', 'st', 'su', 'sv', 'sw', 'ta', 'te', 'tg', 'th', 'ti', 'tk', 'tl', 'tn', 'to', 'tr', 'ts', 'tt', 'tw', 'ty', 'ug', 'uk', 'ur', 'uz', 've', 'vi', 'vo', 'wa', 'wo', 'xh', 'yi', 'yo', 'za', 'zh', 'zu')");
                    table.CheckConstraint("ck_profile_languages_level", "level IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')");
                    table.ForeignKey(
                        name: "fk_profile_languages_profiles_user_id",
                        column: x => x.user_id,
                        principalTable: "profiles",
                        principalColumn: "user_id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_profile_interests_user_id_position",
                table: "profile_interests",
                columns: new[] { "user_id", "position" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_profile_languages_user_id_kind_position",
                table: "profile_languages",
                columns: new[] { "user_id", "kind", "position" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "profile_interests");

            migrationBuilder.DropTable(
                name: "profile_languages");

            migrationBuilder.DropTable(
                name: "profiles");
        }
    }
}
