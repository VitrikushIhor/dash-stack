using DashStack.SocialChat.Api.Hubs;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace DashStack.SocialChat.Api.Authentication;

/// <summary>Sign-in with the service token of core-api, see docs/social-chat/ARCHITECTURE.md §5.</summary>
internal static class ServiceTokenAuthentication
{
    private const string Issuer = "dash-stack-auth";
    private const string Audience = "dash-stack-social";
    private const int MaxKeySetBytes = 64 * 1024;

    // Covers small differences between the clocks of two servers. The .NET default of 5 minutes would double the
    // life of a token.
    private static readonly TimeSpan ClockSkew = TimeSpan.FromSeconds(5);

    public static void AddServiceTokenAuthentication(this IServiceCollection services, string readyTag)
    {
        services.AddOptions<ServiceTokenOptions>()
            .BindConfiguration(ServiceTokenOptions.SectionName)
            .Validate(options => options.IsValid(), $"'{ServiceTokenOptions.SectionName}' needs an absolute http(s) KeySetUrl and valid intervals.");

        services
            .AddHttpClient(ServiceTokenKeySet.HttpClientName, (provider, client) =>
            {
                client.Timeout = provider.GetRequiredService<IOptions<ServiceTokenOptions>>().Value.ReadTimeout;
                client.MaxResponseContentBufferSize = MaxKeySetBytes;
            })
            // Keys come only from the configured address.
            .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler { AllowAutoRedirect = false });
        services.AddSingleton<ServiceTokenKeySet>();
        services.AddHealthChecks().AddCheck<ServiceTokenKeyHealthCheck>("service-token-keys", tags: [readyTag]);

        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer();
        services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme).Configure<ServiceTokenKeySet>(Configure);

        // The fallback also covers endpoints and paths that nobody thought about.
        var signedIn = new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build();
        services.AddAuthorizationBuilder().SetFallbackPolicy(signedIn);
    }

    private static void Configure(JwtBearerOptions options, ServiceTokenKeySet keySet)
    {
        options.TokenHandlers.Clear();
        options.TokenHandlers.Add(new ServiceTokenHandler(keySet) { MapInboundClaims = false });
        options.IncludeErrorDetails = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidAlgorithms = [SecurityAlgorithms.EcdsaSha256],
            ValidIssuer = Issuer,
            ValidAudience = Audience,
            ValidateIssuerSigningKey = true,
            // Only the key that the token names.
            TryAllIssuerSigningKeys = false,
            ClockSkew = ClockSkew,
            NameClaimType = ServiceTokenClaims.UserId,
            RoleClaimType = ServiceTokenClaims.PlatformRole,
        };
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = ReadHubToken,
            OnTokenValidated = RequireUser,
        };
    }

    // A browser cannot set a header for a WebSocket. Everywhere else a token in the URL is ignored.
    private static Task ReadHubToken(MessageReceivedContext context)
    {
        if (context.HttpContext.IsHubRequest() && context.Request.Query["access_token"] is [{ Length: > 0 } token])
        {
            context.Token = token;
        }

        return Task.CompletedTask;
    }

    private static Task RequireUser(TokenValidatedContext context)
    {
        if (context.Principal?.FindCurrentUser() is null)
        {
            context.Fail("The token has no user ID or session ID.");
        }

        return Task.CompletedTask;
    }
}
