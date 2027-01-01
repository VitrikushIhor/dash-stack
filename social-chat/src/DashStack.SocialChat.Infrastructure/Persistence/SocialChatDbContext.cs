using DashStack.SocialChat.Infrastructure.Persistence.Conversations;
using DashStack.SocialChat.Infrastructure.Persistence.Profiles;
using DashStack.SocialChat.Infrastructure.Persistence.Requests;
using Microsoft.AspNetCore.DataProtection.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace DashStack.SocialChat.Infrastructure.Persistence;

internal sealed class SocialChatDbContext(DbContextOptions<SocialChatDbContext> options) : DbContext(options), IDataProtectionKeyContext
{
    public DbSet<ProfileRow> Profiles => Set<ProfileRow>();

    public DbSet<ProfileLanguageRow> ProfileLanguages => Set<ProfileLanguageRow>();

    public DbSet<ProfileInterestRow> ProfileInterests => Set<ProfileInterestRow>();

    public DbSet<ChatRequestRow> ChatRequests => Set<ChatRequestRow>();

    public DbSet<ConversationRow> Conversations => Set<ConversationRow>();

    public DbSet<ConversationMemberRow> ConversationMembers => Set<ConversationMemberRow>();

    /// <summary>Keys that encrypt search cursors, the same for every instance of the service.</summary>
    public DbSet<DataProtectionKey> DataProtectionKeys => Set<DataProtectionKey>();

    protected override void OnModelCreating(ModelBuilder modelBuilder) =>
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(SocialChatDbContext).Assembly);
}
