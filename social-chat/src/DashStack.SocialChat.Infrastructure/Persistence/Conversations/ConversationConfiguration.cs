using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DashStack.SocialChat.Infrastructure.Persistence.Conversations;

/// <summary>
/// Not here, because a check sees a single row: that a DIRECT chat has exactly its two people as members, and that a group
/// has an owner at all.
/// </summary>
internal sealed class ConversationConfiguration : IEntityTypeConfiguration<ConversationRow>, IEntityTypeConfiguration<ConversationMemberRow>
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
            table.HasCheckConstraint("ck_conversations_pair", "user_low_id COLLATE \"C\" < user_high_id COLLATE \"C\"");
            table.HasCheckConstraint("ck_conversations_last_seq", "last_seq >= 0");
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
        builder.Property(member => member.Kind).HasEnumCode();
        builder.Property(member => member.Role).HasEnumCode();
    }
}
