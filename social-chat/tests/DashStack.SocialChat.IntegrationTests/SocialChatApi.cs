using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Testing;
using Npgsql;

namespace DashStack.SocialChat.IntegrationTests;

internal sealed class SocialChatApi : WebApplicationFactory<Program>
{
    public const string AllowedOrigin = "https://app.example.com";

    private readonly string _keySetUrl;
    private readonly PostgresServer? _database;
    private readonly IReadOnlyDictionary<string, string> _settings;
    private readonly TimeProvider _time;
    private readonly Action<IServiceCollection>? _configure;

    /// <summary>The service on a real port, because the hub needs a real WebSocket.</summary>
    public SocialChatApi(
        CoreApi coreApi,
        PostgresServer? database = null,
        IReadOnlyDictionary<string, string>? settings = null,
        TimeProvider? time = null,
        Action<IServiceCollection>? configure = null)
    {
        _keySetUrl = coreApi.KeySetUrl;
        _database = database;
        _settings = settings ?? new Dictionary<string, string>();
        _time = time ?? TimeProvider.System;
        _configure = configure;
        UseKestrel();
        StartServer();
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
        builder.UseUrls("http://127.0.0.1:0");
        if (_database is not null)
        {
            builder.UseSetting(
                "ConnectionStrings:SocialChat",
                new NpgsqlConnectionStringBuilder(_database.ServiceConnectionString)
                {
                    Password = null,
                    // On a very slow machine a queue for the pool can take longer than the default of 15 seconds.
                    Timeout = 120,
                }.ConnectionString);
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

        builder.ConfigureTestServices(services =>
        {
            services.AddSingleton(_time);
            _configure?.Invoke(services);
        });
        builder.ConfigureLogging(logging => logging.AddFakeLogging());
    }
}
