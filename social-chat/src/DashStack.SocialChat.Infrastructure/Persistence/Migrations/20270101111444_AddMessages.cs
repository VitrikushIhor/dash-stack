using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DashStack.SocialChat.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddMessages : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "messages",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    conversation_id = table.Column<Guid>(type: "uuid", nullable: false),
                    seq = table.Column<long>(type: "bigint", nullable: false),
                    kind = table.Column<string>(type: "text", nullable: false),
                    sender_id = table.Column<string>(type: "text", nullable: true),
                    client_message_id = table.Column<Guid>(type: "uuid", nullable: true),
                    body = table.Column<string>(type: "text", nullable: true),
                    created_at = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_messages", x => x.id);
                    table.CheckConstraint("ck_messages_body", "char_length(body) BETWEEN 1 AND 2000 AND body = btrim(body)");
                    table.CheckConstraint("ck_messages_kind", "(kind = 'TEXT' AND sender_id IS NOT NULL) OR (kind = 'SYSTEM' AND client_message_id IS NULL)");
                    table.CheckConstraint("ck_messages_seq", "seq >= 1");
                    table.ForeignKey(
                        name: "fk_messages_conversations_conversation_id",
                        column: x => x.conversation_id,
                        principalTable: "conversations",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            // The introduction of the accepted request becomes the first message, as AcceptRequestHandler does it for new chats.
            // PostgreSQL 15 cannot make a UUID v7, so the time in milliseconds and the version go into a random one.
            migrationBuilder.Sql(
                """
                INSERT INTO messages (id, conversation_id, seq, kind, sender_id, body, created_at)
                SELECT
                    encode(
                        set_bit(
                            set_bit(
                                overlay(
                                    uuid_send(gen_random_uuid())
                                    PLACING substring(int8send(floor(extract(epoch FROM conversations.created_at) * 1000)::bigint) FROM 3)
                                    FROM 1 FOR 6),
                                52, 1),
                            53, 1),
                        'hex')::uuid,
                    conversations.id, 1, 'TEXT', chat_requests.sender_id, chat_requests.intro, conversations.created_at
                FROM conversations
                JOIN chat_requests ON chat_requests.conversation_id = conversations.id;

                UPDATE conversations
                SET last_seq = 1, last_message_at = created_at
                WHERE EXISTS (SELECT FROM messages WHERE messages.conversation_id = conversations.id);
                """);

            migrationBuilder.AddCheckConstraint(
                name: "ck_conversations_last_message_at",
                table: "conversations",
                sql: "(last_seq = 0) = (last_message_at IS NULL)");

            migrationBuilder.CreateIndex(
                name: "ix_conversation_members_user_id_conversation_id",
                table: "conversation_members",
                columns: new[] { "user_id", "conversation_id" });

            migrationBuilder.CreateIndex(
                name: "ix_messages_conversation_id_sender_id_client_message_id",
                table: "messages",
                columns: new[] { "conversation_id", "sender_id", "client_message_id" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_messages_conversation_id_seq",
                table: "messages",
                columns: new[] { "conversation_id", "seq" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "messages");

            migrationBuilder.DropCheckConstraint(
                name: "ck_conversations_last_message_at",
                table: "conversations");

            migrationBuilder.DropIndex(
                name: "ix_conversation_members_user_id_conversation_id",
                table: "conversation_members");

            // So the next Up fills every chat again.
            migrationBuilder.Sql("UPDATE conversations SET last_seq = 0, last_message_at = NULL");
        }
    }
}
