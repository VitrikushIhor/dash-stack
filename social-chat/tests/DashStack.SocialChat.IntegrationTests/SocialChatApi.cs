using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Testing;
using Npgsql;

namespace DashStack.SocialChat.IntegrationTests;

internal sealed class SocialChatApi : WebApplicationFactory<Program>
{
    public const string AllowedOrigin = "https://app.example.com";

    private readonly PostgresServer? _database;
    private readonly string _keySetUrl;
    private readonly IReadOnlyDictionary<string, string> _settings;

    /// <summary>The service without core-api.</summary>
    public SocialChatApi(PostgresServer database)
        : this("http://core-api.invalid/jwks.json", database, new Dictionary<string, string>())
    {
    }

    /// <summary>The service on a real port, because the hub needs a real WebSocket.</summary>
    public SocialChatApi(CoreApi coreApi, IReadOnlyDictionary<string, string>? settings = null)
        : this(coreApi.KeySetUrl, database: null, settings ?? new Dictionary<string, string>())
    {
        UseKestrel(port: 0);
        StartServer();
    }

    private SocialChatApi(string keySetUrl, PostgresServer? database, IReadOnlyDictionary<string, string> settings)
    {
        _keySetUrl = keySetUrl;
        _database = database;
        _settings = settings;
    }

    public FakeLogCollector Logs => Services.GetFakeLogCollector();

    /// <summary>Signs in like a browser: the token is in the address, and Origin names the page.</summary>
    public HubConnection CreateHubConnection(string token, string? origin = AllowedOrigin) =>
        new HubConnectionBuilder()
            .WithUrl(new Uri(ClientOptions.BaseAddress, $"/hubs/chat?access_token={token}"), options =>
            {
                options.Transports = HttpTransportType.WebSockets;
                options.SkipNegotiation = true;
                if (origin is not null)
                {
                    options.Headers["Origin"] = origin;
                }
            })
            .Build();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        if (_database is not null)
        {
            builder.UseSetting(
                "ConnectionStrings:SocialChat",
                new NpgsqlConnectionStringBuilder(_database.ServiceConnectionString) { Password = null }.ConnectionString);
            builder.UseSetting("SOCIAL_CHAT_DB_PASSWORD", PostgresServer.ServicePassword);
        }

        builder.UseSetting("ServiceToken:KeySetUrl", _keySetUrl);
        builder.UseSetting("Hub:AllowedOrigins:0", AllowedOrigin);
        builder.UseSetting("Logging:LogLevel:Default", "Trace");
        builder.UseSetting("Logging:LogLevel:Microsoft.AspNetCore", "Trace");
        builder.UseSetting("Logging:LogLevel:Microsoft.EntityFrameworkCore.Database.Command", "Trace");
        foreach (var (name, value) in _settings)
        {
            builder.UseSetting(name, value);
        }

        builder.ConfigureLogging(logging => logging.AddFakeLogging());
    }
}
