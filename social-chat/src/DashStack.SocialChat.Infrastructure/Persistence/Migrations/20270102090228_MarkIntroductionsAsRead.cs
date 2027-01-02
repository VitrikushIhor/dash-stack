using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DashStack.SocialChat.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class MarkIntroductionsAsRead : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // As ConversationRepository does it for new chats: one person wrote the introduction, and the other one read it
            // to accept. Only an introduction has no client_message_id. A chat without one can start with a message that
            // nobody has read yet.
            migrationBuilder.Sql(
                """
                UPDATE conversation_members
                SET last_read_seq = 1
                FROM messages
                WHERE conversation_members.kind = 'DIRECT'
                    AND conversation_members.last_read_seq = 0
                    AND messages.conversation_id = conversation_members.conversation_id
                    AND messages.seq = 1
                    AND messages.kind = 'TEXT'
                    AND messages.client_message_id IS NULL
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // The version before does not use the marks. They stay, because people can have moved them since.
        }
    }
}
