using DashStack.SocialChat.Api;
using DashStack.SocialChat.Api.Health;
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
builder.Services.AddProblemDetails();
builder.Services.AddOpenApi();

var app = builder.Build();

if (isMigration)
{
    await app.Services.MigrateDatabaseAsync();
    return 0;
}

app.UseHttpLogging();
app.UseExceptionHandler();
app.UseStatusCodePages();
app.MapHealthEndpoints(readyTag: InfrastructureServices.ReadyTag);

await app.RunAsync();
return 0;
