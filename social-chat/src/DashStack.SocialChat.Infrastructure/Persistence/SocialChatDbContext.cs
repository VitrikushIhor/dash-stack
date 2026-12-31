using DashStack.SocialChat.Infrastructure.Persistence.Profiles;
using Microsoft.EntityFrameworkCore;

namespace DashStack.SocialChat.Infrastructure.Persistence;

internal sealed class SocialChatDbContext(DbContextOptions<SocialChatDbContext> options) : DbContext(options)
{
    public DbSet<ProfileRow> Profiles => Set<ProfileRow>();

    public DbSet<ProfileLanguageRow> ProfileLanguages => Set<ProfileLanguageRow>();

    public DbSet<ProfileInterestRow> ProfileInterests => Set<ProfileInterestRow>();

    protected override void OnModelCreating(ModelBuilder modelBuilder) =>
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(SocialChatDbContext).Assembly);
}
