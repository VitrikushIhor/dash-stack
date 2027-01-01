using Microsoft.Extensions.Configuration;
using Npgsql;

namespace DashStack.SocialChat.Infrastructure.Persistence;

internal static class DatabaseConnectionString
{
    private const string Name = "SocialChat";
    private const string PasswordKey = "SOCIAL_CHAT_DB_PASSWORD";

    public static NpgsqlConnectionStringBuilder Read(IConfiguration configuration)
    {
        var builder = new NpgsqlConnectionStringBuilder(
            configuration.GetConnectionString(Name)
            ?? throw new InvalidOperationException($"Connection string '{Name}' is not configured."))
        {
            // The image has no Kerberos library, and trying to load it prints plain text between the JSON logs.
            GssEncryptionMode = GssEncryptionMode.Disable,
            // The server allows 100 connections by default, and core-api needs its share of them. A request that finds
            // none free waits.
            MaxPoolSize = 20,
        };

        // A separate setting, because a ';' in the password would end it inside a connection string.
        if (configuration[PasswordKey] is { Length: > 0 } password)
        {
            builder.Password = password;
        }

        return builder;
    }
}
