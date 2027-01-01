using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace DashStack.SocialChat.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPartnerSearch : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "data_protection_keys",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    friendly_name = table.Column<string>(type: "text", nullable: true),
                    xml = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_data_protection_keys", x => x.id);
                });

            migrationBuilder.CreateIndex(
                name: "ix_profile_languages_language_kind_level_user_id",
                table: "profile_languages",
                columns: new[] { "language", "kind", "level", "user_id" });

            migrationBuilder.CreateIndex(
                name: "ix_profile_interests_interest_user_id",
                table: "profile_interests",
                columns: new[] { "interest", "user_id" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "data_protection_keys");

            migrationBuilder.DropIndex(
                name: "ix_profile_languages_language_kind_level_user_id",
                table: "profile_languages");

            migrationBuilder.DropIndex(
                name: "ix_profile_interests_interest_user_id",
                table: "profile_interests");
        }
    }
}
