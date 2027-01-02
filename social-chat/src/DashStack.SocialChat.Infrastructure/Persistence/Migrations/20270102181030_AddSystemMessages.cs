using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DashStack.SocialChat.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddSystemMessages : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "event",
                table: "messages",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "subject_id",
                table: "messages",
                type: "text",
                nullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "ck_messages_event",
                table: "messages",
                sql: "event IS NULL\nOR (kind = 'SYSTEM' AND sender_id IS NOT NULL AND event IN ('CREATED', 'JOINED', 'LEFT', 'REMOVED', 'RENAMED', 'OWNER_CHANGED') AND (event = 'RENAMED' OR body IS NULL))");

            migrationBuilder.AddCheckConstraint(
                name: "ck_messages_subject_id",
                table: "messages",
                sql: "(subject_id IS NOT NULL) = (event IS NOT NULL AND event IN ('REMOVED', 'OWNER_CHANGED')) AND (subject_id IS NULL OR subject_id <> sender_id)");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // System messages stay, but nobody knows any more what they said. Without them seq would have gaps.
            migrationBuilder.DropCheckConstraint(
                name: "ck_messages_event",
                table: "messages");

            migrationBuilder.DropCheckConstraint(
                name: "ck_messages_subject_id",
                table: "messages");

            migrationBuilder.DropColumn(
                name: "event",
                table: "messages");

            migrationBuilder.DropColumn(
                name: "subject_id",
                table: "messages");
        }
    }
}
