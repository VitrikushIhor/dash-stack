using DashStack.SocialChat.Infrastructure.Persistence.Profiles;
using Microsoft.AspNetCore.DataProtection.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace DashStack.SocialChat.Infrastructure.Persistence;

internal sealed class SocialChatDbContext(DbContextOptions<SocialChatDbContext> options) : DbContext(options), IDataProtectionKeyContext
{
    public DbSet<ProfileRow> Profiles => Set<ProfileRow>();

    public DbSet<ProfileLanguageRow> ProfileLanguages => Set<ProfileLanguageRow>();

    public DbSet<ProfileInterestRow> ProfileInterests => Set<ProfileInterestRow>();

    /// <summary>Keys that encrypt search cursors, the same for every instance of the service.</summary>
    public DbSet<DataProtectionKey> DataProtectionKeys => Set<DataProtectionKey>();

    protected override void OnModelCreating(ModelBuilder modelBuilder) =>
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(SocialChatDbContext).Assembly);
}
