using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DashStack.SocialChat.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddChatRequests : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "conversations",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    kind = table.Column<string>(type: "text", nullable: false),
                    title = table.Column<string>(type: "text", nullable: true),
                    user_low_id = table.Column<string>(type: "text", nullable: true),
                    user_high_id = table.Column<string>(type: "text", nullable: true),
                    last_seq = table.Column<long>(type: "bigint", nullable: false),
                    last_message_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_conversations", x => x.id);
                    table.UniqueConstraint("ak_conversations_id_kind", x => new { x.id, x.kind });
                    table.CheckConstraint("ck_conversations_kind", "(kind = 'DIRECT' AND title IS NULL AND user_low_id IS NOT NULL AND user_high_id IS NOT NULL)\nOR (kind = 'GROUP' AND title IS NOT NULL AND user_low_id IS NULL AND user_high_id IS NULL)");
                    table.CheckConstraint("ck_conversations_last_seq", "last_seq >= 0");
                    table.CheckConstraint("ck_conversations_pair", "user_low_id COLLATE \"C\" < user_high_id COLLATE \"C\"");
                });

            migrationBuilder.CreateTable(
                name: "chat_requests",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    sender_id = table.Column<string>(type: "text", nullable: false),
                    recipient_id = table.Column<string>(type: "text", nullable: false),
                    user_low_id = table.Column<string>(type: "text", nullable: false, computedColumnSql: "least(sender_id COLLATE \"C\", recipient_id COLLATE \"C\")", stored: true),
                    user_high_id = table.Column<string>(type: "text", nullable: false, computedColumnSql: "greatest(sender_id COLLATE \"C\", recipient_id COLLATE \"C\")", stored: true),
                    intro = table.Column<string>(type: "text", nullable: false),
                    status = table.Column<string>(type: "text", nullable: false),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    expires_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    conversation_id = table.Column<Guid>(type: "uuid", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_chat_requests", x => x.id);
                    table.CheckConstraint("ck_chat_requests_conversation_id", "(status = 'ACCEPTED') = (conversation_id IS NOT NULL)");
                    table.CheckConstraint("ck_chat_requests_expires_at", "expires_at = created_at + interval '336 hours'");
                    table.CheckConstraint("ck_chat_requests_intro", "char_length(intro) BETWEEN 10 AND 300 AND intro = btrim(intro)");
                    table.CheckConstraint("ck_chat_requests_people", "sender_id <> recipient_id");
                    table.CheckConstraint("ck_chat_requests_status", "status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'EXPIRED')");
                    table.ForeignKey(
                        name: "fk_chat_requests_conversations_conversation_id",
                        column: x => x.conversation_id,
                        principalTable: "conversations",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "fk_chat_requests_profiles_recipient_id",
                        column: x => x.recipient_id,
                        principalTable: "profiles",
                        principalColumn: "user_id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "fk_chat_requests_profiles_sender_id",
                        column: x => x.sender_id,
                        principalTable: "profiles",
                        principalColumn: "user_id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "conversation_members",
                columns: table => new
                {
                    conversation_id = table.Column<Guid>(type: "uuid", nullable: false),
                    user_id = table.Column<string>(type: "text", nullable: false),
                    kind = table.Column<string>(type: "text", nullable: false),
                    role = table.Column<string>(type: "text", nullable: false),
                    joined_seq = table.Column<long>(type: "bigint", nullable: false),
                    last_read_seq = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_conversation_members", x => new { x.conversation_id, x.user_id });
                    table.CheckConstraint("ck_conversation_members_role", "role = 'MEMBER' OR (role = 'OWNER' AND kind = 'GROUP')");
                    table.CheckConstraint("ck_conversation_members_seq", "joined_seq >= 0 AND last_read_seq >= 0");
                    table.CheckConstraint("ck_conversation_members_user_id", "user_id <> ''");
                    table.ForeignKey(
                        name: "fk_conversation_members_conversations_conversation_id_kind",
                        columns: x => new { x.conversation_id, x.kind },
                        principalTable: "conversations",
                        principalColumns: new[] { "id", "kind" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_chat_requests_conversation_id",
                table: "chat_requests",
                column: "conversation_id",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_chat_requests_open_pair",
                table: "chat_requests",
                columns: new[] { "user_low_id", "user_high_id" },
                unique: true,
                filter: "status = 'PENDING'");

            migrationBuilder.CreateIndex(
                name: "ix_chat_requests_recipient_id_created_at_id",
                table: "chat_requests",
                columns: new[] { "recipient_id", "created_at", "id" });

            migrationBuilder.CreateIndex(
                name: "ix_chat_requests_sender_id_created_at_id",
                table: "chat_requests",
                columns: new[] { "sender_id", "created_at", "id" });

            migrationBuilder.CreateIndex(
                name: "ix_conversation_members_conversation_id_kind",
                table: "conversation_members",
                columns: new[] { "conversation_id", "kind" });

            migrationBuilder.CreateIndex(
                name: "ix_conversation_members_owner",
                table: "conversation_members",
                column: "conversation_id",
                unique: true,
                filter: "role = 'OWNER'");

            migrationBuilder.CreateIndex(
                name: "ix_conversations_user_high_id",
                table: "conversations",
                column: "user_high_id");

            migrationBuilder.CreateIndex(
                name: "ix_conversations_user_low_id_user_high_id",
                table: "conversations",
                columns: new[] { "user_low_id", "user_high_id" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "chat_requests");

            migrationBuilder.DropTable(
                name: "conversation_members");

            migrationBuilder.DropTable(
                name: "conversations");
        }
    }
}
