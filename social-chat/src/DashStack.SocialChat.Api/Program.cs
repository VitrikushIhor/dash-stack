using System.Reflection;
using DashStack.SocialChat.Api;
using DashStack.SocialChat.Api.Authentication;
using DashStack.SocialChat.Api.Errors;
using DashStack.SocialChat.Api.Health;
using DashStack.SocialChat.Api.Hubs;
using DashStack.SocialChat.Api.Observability;
using DashStack.SocialChat.Infrastructure;

if (!CommandLine.TryParse(args, out var isMigration))
{
    await Console.Error.WriteLineAsync($"Unknown arguments. Use no command to start the service, or only '{CommandLine.MigrateCommand}'.");
    return 1;
}

var builder = WebApplication.CreateBuilder(args);

builder.AddSafeLogging();
builder.Services.AddInfrastructure();
builder.Services.AddServiceTokenAuthentication(readyTag: InfrastructureServices.ReadyTag);
builder.Services.AddHubs();
builder.Services.AddProblemDetails(options => options.CustomizeProblemDetails = ErrorCodes.AddTo);
builder.Services.AddOpenApi();

// The build also starts this host, without settings and core-api, to write the OpenAPI document.
if (Assembly.GetEntryAssembly()?.GetName().Name != "GetDocument.Insider")
{
    builder.Services.AddOptions<ServiceTokenOptions>().ValidateOnStart();
    builder.Services.AddOptions<HubAccessOptions>().ValidateOnStart();
    builder.Services.AddHostedService<ServiceTokenKeyRefresher>();
}

var app = builder.Build();

if (isMigration)
{
    await app.Services.MigrateDatabaseAsync();
    return 0;
}

app.UseHttpLogging();
app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseMiddleware<HubOriginCheck>();
app.UseAuthentication();
app.UseAuthorization();
app.MapHealthEndpoints(readyTag: InfrastructureServices.ReadyTag);
app.MapHubs();

await app.RunAsync();
return 0;
