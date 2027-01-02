using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Groups;
using DashStack.SocialChat.Domain.Requests;
using DashStack.SocialChat.Infrastructure.Persistence.Conversations;
using DashStack.SocialChat.Infrastructure.Persistence.Profiles;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace DashStack.SocialChat.Infrastructure.Persistence.Groups;

/// <summary>The rules of <see cref="GroupInvite"/> as constraints. The code makes sure that the conversation is a GROUP.</summary>
internal sealed class GroupConfiguration : IEntityTypeConfiguration<GroupInviteRow>, IEntityTypeConfiguration<GroupActionRow>
{
    public void Configure(EntityTypeBuilder<GroupInviteRow> builder)
    {
        builder.ToTable("group_invites", table =>
        {
            table.HasCheckConstraint("ck_group_invites_people", "inviter_id <> invitee_id");
            table.HasCheckConstraint("ck_group_invites_status", $"status IN ({Quote(EnumCode.All<RequestStatus>())})");
            // In hours, because a day of PostgreSQL has 23 or 25 hours when the clocks change.
            table.HasCheckConstraint(
                "ck_group_invites_expires_at",
                $"expires_at = created_at + interval '{(int)GroupInvite.Life.TotalHours} hours'");
        });
        builder.HasKey(invite => invite.Id);
        builder.Property(invite => invite.Id).ValueGeneratedNever();
        builder.Property(invite => invite.Status).HasEnumCode();
        builder.HasIndex(invite => new { invite.ConversationId, invite.InviteeId })
            .IsUnique()
            .HasFilter("status = 'PENDING'")
            .HasDatabaseName("ix_group_invites_open_invitee");
        // For the owner, and for the foreign key.
        builder.HasIndex(invite => new { invite.ConversationId, invite.CreatedAt, invite.Id });
        // For the list of my invites, and for the foreign key.
        builder.HasIndex(invite => new { invite.InviteeId, invite.CreatedAt, invite.Id });

        builder.HasOne<ConversationRow>().WithMany().HasForeignKey(invite => invite.ConversationId).OnDelete(DeleteBehavior.Cascade);
        // Not for the inviter: an invite belongs to the group and stays when they leave.
        builder.HasOne<ProfileRow>().WithMany().HasForeignKey(invite => invite.InviteeId).OnDelete(DeleteBehavior.Cascade);
    }

    public void Configure(EntityTypeBuilder<GroupActionRow> builder)
    {
        builder.ToTable("group_actions", table =>
            table.HasCheckConstraint("ck_group_actions_action", $"action IN ({Quote(EnumCode.All<GroupAction>())})"));
        builder.HasKey(action => action.Id);
        builder.Property(action => action.Id).ValueGeneratedNever();
        builder.Property(action => action.Action).HasEnumCode();
        builder.HasIndex(action => new { action.UserId, action.Action, action.CreatedAt });
    }

    private static string Quote(IEnumerable<string> codes) => string.Join(", ", codes.Select(code => $"'{code}'"));
}
