using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Requests;
using DashStack.SocialChat.Infrastructure.Persistence.Conversations;
using DashStack.SocialChat.Infrastructure.Persistence.Profiles;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DashStack.SocialChat.Infrastructure.Persistence.Requests;

/// <summary>The rules of <see cref="ChatRequest"/> as constraints.</summary>
internal sealed class ChatRequestConfiguration : IEntityTypeConfiguration<ChatRequestRow>
{
    public void Configure(EntityTypeBuilder<ChatRequestRow> builder)
    {
        var codes = string.Join(", ", EnumCode.All<RequestStatus>().Select(code => $"'{code}'"));

        builder.ToTable("chat_requests", table =>
        {
            table.HasCheckConstraint("ck_chat_requests_people", "sender_id <> recipient_id");
            table.HasCheckConstraint(
                "ck_chat_requests_intro",
                $"char_length(intro) BETWEEN {ChatRequest.MinIntroLength} AND {ChatRequest.MaxIntroLength} AND intro = btrim(intro)");
            table.HasCheckConstraint("ck_chat_requests_status", $"status IN ({codes})");
            // In hours, because a day of PostgreSQL has 23 or 25 hours when the clocks change.
            table.HasCheckConstraint(
                "ck_chat_requests_expires_at",
                $"expires_at = created_at + interval '{(int)ChatRequest.Life.TotalHours} hours'");
            table.HasCheckConstraint("ck_chat_requests_conversation_id", "(status = 'ACCEPTED') = (conversation_id IS NOT NULL)");
        });
        builder.HasKey(request => request.Id);
        builder.Property(request => request.Id).ValueGeneratedNever();
        builder.Property(request => request.Status).HasEnumCode();
        // The same order as UserPair, whatever the language of the database is.
        builder.Property(request => request.UserLowId)
            .HasComputedColumnSql("least(sender_id COLLATE \"C\", recipient_id COLLATE \"C\")", stored: true);
        builder.Property(request => request.UserHighId)
            .HasComputedColumnSql("greatest(sender_id COLLATE \"C\", recipient_id COLLATE \"C\")", stored: true);

        builder.HasIndex(request => new { request.UserLowId, request.UserHighId }, "ix_chat_requests_open_pair")
            .IsUnique()
            .HasFilter("status = 'PENDING'")
            .HasDatabaseName("ix_chat_requests_open_pair");
        builder.HasIndex(request => new { request.RecipientId, request.CreatedAt, request.Id });
        builder.HasIndex(request => new { request.SenderId, request.CreatedAt, request.Id });
        builder.HasIndex(request => request.ConversationId).IsUnique();

        builder.HasOne<ProfileRow>().WithMany().HasForeignKey(request => request.SenderId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<ProfileRow>().WithMany().HasForeignKey(request => request.RecipientId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<ConversationRow>().WithOne()
            .HasForeignKey<ChatRequestRow>(request => request.ConversationId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
