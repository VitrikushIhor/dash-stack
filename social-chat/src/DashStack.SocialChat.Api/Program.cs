using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;
using DashStack.SocialChat.Api;
using DashStack.SocialChat.Api.Authentication;
using DashStack.SocialChat.Api.Conversations;
using DashStack.SocialChat.Api.Errors;
using DashStack.SocialChat.Api.Groups;
using DashStack.SocialChat.Api.Health;
using DashStack.SocialChat.Api.Hubs;
using DashStack.SocialChat.Api.Limits;
using DashStack.SocialChat.Api.Observability;
using DashStack.SocialChat.Api.OpenApi;
using DashStack.SocialChat.Api.Partners;
using DashStack.SocialChat.Api.Profiles;
using DashStack.SocialChat.Api.Requests;
using DashStack.SocialChat.Infrastructure;

if (!CommandLine.TryParse(args, out var isMigration))
{
    await Console.Error.WriteLineAsync($"Unknown arguments. Use no command to start the service, or only '{CommandLine.MigrateCommand}'.");
    return 1;
}

var builder = WebApplication.CreateBuilder(args);

builder.AddSafeLogging();
builder.AddRequestBodyLimits();
builder.Services.AddInfrastructure();
builder.Services.AddServiceTokenAuthentication(readyTag: InfrastructureServices.ReadyTag);
builder.Services.AddHubs();
builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.SnakeCaseUpper, allowIntegerValues: false));
    // The default also reads numbers from text, and the OpenAPI document would show every number as text too.
    options.SerializerOptions.NumberHandling = JsonNumberHandling.Strict;
});
builder.Services.AddErrorResponses();
builder.Services.AddProfiles();
builder.Services.AddPartners();
builder.Services.AddRequests();
builder.Services.AddConversations();
builder.Services.AddGroups();
builder.Services.AddLimits();
builder.Services.AddOpenApiContract();

// The build also starts this host, without settings and core-api, to write the OpenAPI document.
if (Assembly.GetEntryAssembly()?.GetName().Name != "GetDocument.Insider")
{
    builder.Services.AddOptions<ServiceTokenOptions>().ValidateOnStart();
    builder.Services.AddOptions<HubAccessOptions>().ValidateOnStart();
    builder.Services.AddOptions<LimitOptions>().ValidateOnStart();
    builder.Services.AddHostedService<ServiceTokenKeyRefresher>();
    builder.Services.AddSharedEncryptionKeys();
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
// After sign-in, because every limit is for one person, and before the body and the database.
app.UseRateLimiter();
app.UseUtf8Bodies();
app.MapHealthEndpoints(readyTag: InfrastructureServices.ReadyTag);
app.MapHubs();
app.MapProfileEndpoints();
app.MapPartnerEndpoints();
app.MapRequestEndpoints();
app.MapConversationEndpoints();
app.MapGroupEndpoints();

await app.RunAsync();
return 0;
