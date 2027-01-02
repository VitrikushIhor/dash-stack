using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Conversations;
using DashStack.SocialChat.Domain.Groups;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DashStack.SocialChat.Infrastructure.Persistence.Conversations;

/// <summary>
/// Not here, because a check sees a single row: that a DIRECT chat has exactly its two people as members, and that a group
/// has an owner at all.
/// </summary>
internal sealed class ConversationConfiguration :
    IEntityTypeConfiguration<ConversationRow>,
    IEntityTypeConfiguration<ConversationMemberRow>,
    IEntityTypeConfiguration<MessageRow>
{
    public void Configure(EntityTypeBuilder<ConversationRow> builder)
    {
        builder.ToTable("conversations", table =>
        {
            table.HasCheckConstraint(
                "ck_conversations_kind",
                """
                (kind = 'DIRECT' AND title IS NULL AND user_low_id IS NOT NULL AND user_high_id IS NOT NULL)
                OR (kind = 'GROUP' AND title IS NOT NULL AND user_low_id IS NULL AND user_high_id IS NULL)
                """);
            table.HasCheckConstraint(
                "ck_conversations_title",
                $"char_length(title) BETWEEN {GroupTitle.MinLength} AND {GroupTitle.MaxLength} AND title = btrim(title)");
            table.HasCheckConstraint("ck_conversations_pair", "user_low_id COLLATE \"C\" < user_high_id COLLATE \"C\"");
            table.HasCheckConstraint("ck_conversations_last_seq", "last_seq >= 0");
            table.HasCheckConstraint("ck_conversations_last_message_at", "(last_seq = 0) = (last_message_at IS NULL)");
        });
        builder.HasKey(conversation => conversation.Id);
        builder.HasAlternateKey(conversation => new { conversation.Id, conversation.Kind });
        builder.Property(conversation => conversation.Id).ValueGeneratedNever();
        builder.Property(conversation => conversation.Kind).HasEnumCode();
        builder.HasIndex(conversation => new { conversation.UserLowId, conversation.UserHighId }).IsUnique();
        // For partner search: my chats where my ID is the greater one.
        builder.HasIndex(conversation => conversation.UserHighId);
        builder.HasMany(conversation => conversation.Members).WithOne()
            .HasForeignKey(member => new { member.ConversationId, member.Kind })
            .HasPrincipalKey(conversation => new { conversation.Id, conversation.Kind });
        builder.HasMany(conversation => conversation.Messages).WithOne().HasForeignKey(message => message.ConversationId);
    }

    public void Configure(EntityTypeBuilder<ConversationMemberRow> builder)
    {
        builder.ToTable("conversation_members", table =>
        {
            table.HasCheckConstraint("ck_conversation_members_user_id", "user_id <> ''");
            table.HasCheckConstraint("ck_conversation_members_role", "role = 'MEMBER' OR (role = 'OWNER' AND kind = 'GROUP')");
            table.HasCheckConstraint("ck_conversation_members_seq", "joined_seq >= 0 AND last_read_seq >= 0");
        });
        builder.HasKey(member => new { member.ConversationId, member.UserId });
        builder.HasIndex(member => member.ConversationId)
            .IsUnique()
            .HasFilter("role = 'OWNER'")
            .HasDatabaseName("ix_conversation_members_owner");
        // For the list of my chats.
        builder.HasIndex(member => new { member.UserId, member.ConversationId });
        builder.Property(member => member.Kind).HasEnumCode();
        builder.Property(member => member.Role).HasEnumCode();
        // The service always sets it. The default is for the version before, which can still run during the migration.
        builder.Property(member => member.JoinedAt).HasDefaultValueSql("now()");
    }

    public void Configure(EntityTypeBuilder<MessageRow> builder)
    {
        builder.ToTable("messages", table =>
        {
            table.HasCheckConstraint("ck_messages_seq", "seq >= 1");
            table.HasCheckConstraint(
                "ck_messages_kind",
                "(kind = 'TEXT' AND sender_id IS NOT NULL) OR (kind = 'SYSTEM' AND client_message_id IS NULL)");
            table.HasCheckConstraint(
                "ck_messages_body",
                $"char_length(body) BETWEEN 1 AND {TextMessage.MaxLength} AND body = btrim(body)");
            // A SYSTEM message without an event is only there when the version before ran in between and the columns are new again.
            table.HasCheckConstraint(
                "ck_messages_event",
                $"""
                event IS NULL
                OR (kind = 'SYSTEM' AND sender_id IS NOT NULL AND event IN ({string.Join(", ", EnumCode.All<SystemEvent>().Select(code => $"'{code}'"))}) AND (event = 'RENAMED' OR body IS NULL))
                """);
            table.HasCheckConstraint(
                "ck_messages_subject_id",
                "(subject_id IS NOT NULL) = (event IS NOT NULL AND event IN ('REMOVED', 'OWNER_CHANGED')) AND (subject_id IS NULL OR subject_id <> sender_id)");
        });
        builder.HasKey(message => message.Id);
        builder.Property(message => message.Id).ValueGeneratedNever();
        builder.Property(message => message.Kind).HasEnumCode();
        builder.Property(message => message.Event).HasEnumCode();
        // Also finds the history and the last message of a chat.
        builder.HasIndex(message => new { message.ConversationId, message.Seq }).IsUnique();
        builder.HasIndex(message => new { message.ConversationId, message.SenderId, message.ClientMessageId }).IsUnique();
    }
}
