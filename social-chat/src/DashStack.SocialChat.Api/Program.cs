using DashStack.SocialChat.Api.Health;
using DashStack.SocialChat.Api.Observability;
using DashStack.SocialChat.Infrastructure;

const string migrateCommand = "migrate";

var builder = WebApplication.CreateBuilder(args);

builder.AddSafeLogging();
builder.Services.AddInfrastructure();
builder.Services.AddProblemDetails();
builder.Services.AddOpenApi();

var app = builder.Build();

if (args is [migrateCommand])
{
    await app.Services.MigrateDatabaseAsync();
    return;
}

app.UseHttpLogging();
app.UseExceptionHandler();
app.UseStatusCodePages();
app.MapHealthEndpoints(readyTag: InfrastructureServices.ReadyTag);

await app.RunAsync();
