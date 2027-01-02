using System.Net;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>Has the steps that tests about chats and messages share.</summary>
public abstract class ChatTestBase(PostgresServer server, CoreApi coreApi) : RequestTestBase(server, coreApi)
{
    protected const string UnknownId = "0198b0a0-0000-7000-8000-000000000000";

    protected static readonly Dictionary<string, string> NoLimit = new() { ["Limits:MessagesPerTenSeconds"] = "100000" };

    protected static CancellationToken Cancellation => TestContext.Current.CancellationToken;

    protected async Task<string> OpenChatAsync(string from, string to) =>
        (await AcceptAsync(to, await RequestAsync(from, to))).Text("conversationId")!;

    private protected Task<ChatTab> OpenTabAsync(string userId, SocialChatApi? api = null, TimeSpan? life = null, string sessionId = "first-session") =>
        ChatTab.OpenAsync(api ?? Api, CoreApi.Key.Sign(new() { UserId = userId, SessionId = sessionId, Life = life ?? TimeSpan.FromMinutes(5) }));

    private protected async Task<SocialChatApi> StartAsync(
        Dictionary<string, string>? settings = null,
        TimeProvider? time = null,
        Action<IServiceCollection>? configure = null)
    {
        var api = new SocialChatApi(CoreApi, Server, settings, time, configure);
        await Eventually.IsTrueAsync(async () =>
        {
            using var client = api.CreateClient();
            using var response = await client.GetAsync("/health/ready", Cancellation);
            return response.StatusCode == HttpStatusCode.OK;
        });
        return api;
    }

    private protected async Task<HeldLock> LockAsync(string chat)
    {
        var connection = new NpgsqlConnection(Server.ServiceConnectionString);
        await connection.OpenAsync(Cancellation);
        var hold = new HeldLock(connection, await connection.BeginTransactionAsync(Cancellation));
        await hold.ExecuteAsync($"SELECT FROM conversations WHERE id = '{chat}' FOR UPDATE");
        return hold;
    }

    protected Task WaitForLockAsync(string query = "FOR UPDATE", int count = 1) => Eventually.IsTrueAsync(async () =>
        await CountAsync($"pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE '%{query}%'") == count);

    /// <summary>Waits until the service knows that a tab is closed. Only for a test that closes no other tab before.</summary>
    protected Task WaitForClosedTabAsync() => WaitAsync(() =>
        Api.Logs.GetSnapshot().Any(record => record.Message.StartsWith("Removing connection", StringComparison.Ordinal)));

    /// <summary>Adds messages like a sender must do it: the row of the chat is locked until the commit.</summary>
    protected Task<object?> AddMessagesAsync(string chat, string senderId, int count) => ExecuteAsync(
        $"""
        WITH chat AS (
            UPDATE conversations SET last_seq = last_seq + {count}, last_message_at = clock_timestamp() WHERE id = '{chat}' RETURNING id, last_seq - {count} AS old_seq
        )
        INSERT INTO messages (id, conversation_id, seq, kind, sender_id, client_message_id, body, created_at)
        SELECT gen_random_uuid(), id, old_seq + n, 'TEXT', '{senderId}', gen_random_uuid(), 'Message ' || old_seq + n, clock_timestamp()
        FROM chat, generate_series(1, {count}) AS n
        """);

    protected async Task<string> StoreGroupAsync(string title, params (string UserId, int JoinedSeq)[] members) => (string)(await ExecuteAsync(
        $"""
        WITH chat AS (
            INSERT INTO conversations (id, kind, title, last_seq, created_at) VALUES (gen_random_uuid(), 'GROUP', '{title}', 0, now()) RETURNING id
        ), people AS (
            INSERT INTO conversation_members (conversation_id, user_id, kind, role, joined_seq, last_read_seq)
            SELECT id, user_id, 'GROUP', 'MEMBER', joined_seq, 0
            FROM chat, (VALUES {string.Join(", ", members.Select(member => $"('{member.UserId}', {member.JoinedSeq})"))}) AS people (user_id, joined_seq)
        )
        SELECT id::text FROM chat
        """))!;

    protected static Task WaitAsync(Func<bool> condition) => Eventually.IsTrueAsync(() => Task.FromResult(condition()));

    private protected static async Task DisposeAsync(IEnumerable<ChatTab> tabs)
    {
        foreach (var tab in tabs)
        {
            await tab.DisposeAsync();
        }
    }

    private protected sealed class HeldLock(NpgsqlConnection connection, NpgsqlTransaction transaction) : IAsyncDisposable
    {
        public async Task ExecuteAsync(string sql)
        {
            await using var command = new NpgsqlCommand(sql, connection, transaction);
            await command.ExecuteNonQueryAsync(Cancellation);
        }

        public Task CommitAsync() => transaction.CommitAsync(Cancellation);

        public async ValueTask DisposeAsync()
        {
            await transaction.DisposeAsync();
            await connection.DisposeAsync();
        }
    }
}
