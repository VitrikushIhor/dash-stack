using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DashStack.SocialChat.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddGroups : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "joined_at",
                table: "conversation_members",
                type: "timestamp with time zone",
                nullable: false,
                defaultValueSql: "now()");

            // Both people of a one to one chat are there from its start, as ConversationRepository does it for new chats.
            migrationBuilder.Sql(
                """
                UPDATE conversation_members
                SET joined_at = conversations.created_at
                FROM conversations
                WHERE conversations.id = conversation_members.conversation_id
                """);

            migrationBuilder.CreateTable(
                name: "group_actions",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<string>(type: "text", nullable: false),
                    action = table.Column<string>(type: "text", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_group_actions", x => x.id);
                    table.CheckConstraint("ck_group_actions_action", "action IN ('CREATE', 'INVITE')");
                });

            migrationBuilder.CreateTable(
                name: "group_invites",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    conversation_id = table.Column<Guid>(type: "uuid", nullable: false),
                    inviter_id = table.Column<string>(type: "text", nullable: false),
                    invitee_id = table.Column<string>(type: "text", nullable: false),
                    status = table.Column<string>(type: "text", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    expires_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_group_invites", x => x.id);
                    table.CheckConstraint("ck_group_invites_expires_at", "expires_at = created_at + interval '336 hours'");
                    table.CheckConstraint("ck_group_invites_people", "inviter_id <> invitee_id");
                    table.CheckConstraint("ck_group_invites_status", "status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'EXPIRED')");
                    table.ForeignKey(
                        name: "fk_group_invites_conversations_conversation_id",
                        column: x => x.conversation_id,
                        principalTable: "conversations",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_group_invites_profiles_invitee_id",
                        column: x => x.invitee_id,
                        principalTable: "profiles",
                        principalColumn: "user_id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.AddCheckConstraint(
                name: "ck_conversations_title",
                table: "conversations",
                sql: "char_length(title) BETWEEN 3 AND 60 AND title = btrim(title)");

            migrationBuilder.CreateIndex(
                name: "ix_group_actions_user_id_action_created_at",
                table: "group_actions",
                columns: new[] { "user_id", "action", "created_at" });

            migrationBuilder.CreateIndex(
                name: "ix_group_invites_conversation_id_created_at_id",
                table: "group_invites",
                columns: new[] { "conversation_id", "created_at", "id" });

            migrationBuilder.CreateIndex(
                name: "ix_group_invites_invitee_id_created_at_id",
                table: "group_invites",
                columns: new[] { "invitee_id", "created_at", "id" });

            migrationBuilder.CreateIndex(
                name: "ix_group_invites_open_invitee",
                table: "group_invites",
                columns: new[] { "conversation_id", "invitee_id" },
                unique: true,
                filter: "status = 'PENDING'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "group_actions");

            migrationBuilder.DropTable(
                name: "group_invites");

            migrationBuilder.DropCheckConstraint(
                name: "ck_conversations_title",
                table: "conversations");

            migrationBuilder.DropColumn(
                name: "joined_at",
                table: "conversation_members");
        }
    }
}
