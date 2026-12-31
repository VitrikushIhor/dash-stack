using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Testing;
using Npgsql;

namespace DashStack.SocialChat.IntegrationTests;

internal sealed class SocialChatApi(PostgresServer server) : WebApplicationFactory<Program>
{
    public FakeLogCollector Logs => Services.GetFakeLogCollector();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting(
            "ConnectionStrings:SocialChat",
            new NpgsqlConnectionStringBuilder(server.ServiceConnectionString) { Password = null }.ConnectionString);
        builder.UseSetting("SOCIAL_CHAT_DB_PASSWORD", PostgresServer.ServicePassword);
        builder.UseSetting("Logging:LogLevel:Default", "Trace");
        builder.UseSetting("Logging:LogLevel:Microsoft.AspNetCore", "Trace");
        builder.UseSetting("Logging:LogLevel:Microsoft.EntityFrameworkCore.Database.Command", "Trace");
        builder.ConfigureLogging(logging => logging.AddFakeLogging());
    }
}
