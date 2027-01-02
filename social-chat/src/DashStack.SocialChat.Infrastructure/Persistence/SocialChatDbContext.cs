using DashStack.SocialChat.Infrastructure.Persistence.Conversations;
using DashStack.SocialChat.Infrastructure.Persistence.Groups;
using DashStack.SocialChat.Infrastructure.Persistence.Profiles;
using DashStack.SocialChat.Infrastructure.Persistence.Requests;
using Microsoft.AspNetCore.DataProtection.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Conventions;

namespace DashStack.SocialChat.Infrastructure.Persistence;

internal sealed class SocialChatDbContext(DbContextOptions<SocialChatDbContext> options) : DbContext(options), IDataProtectionKeyContext
{
    public DbSet<ProfileRow> Profiles => Set<ProfileRow>();

    public DbSet<ProfileLanguageRow> ProfileLanguages => Set<ProfileLanguageRow>();

    public DbSet<ProfileInterestRow> ProfileInterests => Set<ProfileInterestRow>();

    public DbSet<ChatRequestRow> ChatRequests => Set<ChatRequestRow>();

    public DbSet<ConversationRow> Conversations => Set<ConversationRow>();

    public DbSet<ConversationMemberRow> ConversationMembers => Set<ConversationMemberRow>();

    public DbSet<MessageRow> Messages => Set<MessageRow>();

    public DbSet<GroupInviteRow> GroupInvites => Set<GroupInviteRow>();

    public DbSet<GroupActionRow> GroupActions => Set<GroupActionRow>();

    /// <summary>Keys that encrypt search cursors, the same for every instance of the service.</summary>
    public DbSet<DataProtectionKey> DataProtectionKeys => Set<DataProtectionKey>();

    // Every index is written in the configurations. The convention would add one for the foreign key of conversation_members,
    // whose primary key already starts with the same column. A new foreign key needs its own index, if no other one covers it.
    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder) =>
        configurationBuilder.Conventions.Remove<ForeignKeyIndexConvention>();

    protected override void OnModelCreating(ModelBuilder modelBuilder) =>
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(SocialChatDbContext).Assembly);
}
