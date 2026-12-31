using Microsoft.EntityFrameworkCore;

namespace DashStack.SocialChat.Infrastructure.Persistence;

internal sealed class SocialChatDbContext(DbContextOptions<SocialChatDbContext> options) : DbContext(options);
