using System.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Npgsql;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>Collects the queries that the service really sends, to look at their plans.</summary>
internal sealed class SentCommands : IObserver<DiagnosticListener>, IObserver<KeyValuePair<string, object?>>, IDisposable
{
    private readonly List<IDisposable> _subscriptions = [];
    private int _port;

    public List<NpgsqlCommand> All { get; } = [];

    /// <summary>Only for one server, because other tests run in the same process.</summary>
    public IDisposable Listen(string connectionString)
    {
        _port = new NpgsqlConnectionStringBuilder(connectionString).Port;
        return DiagnosticListener.AllListeners.Subscribe(this);
    }

    /// <summary>Runs the query again and returns its plan.</summary>
    public static async Task<string> ExplainAsync(NpgsqlCommand command, string connectionString)
    {
        await using var connection = new NpgsqlConnection(connectionString);
        await connection.OpenAsync(TestContext.Current.CancellationToken);
        await using var explain = command.Clone();
        explain.Connection = connection;
        explain.CommandText = $"EXPLAIN (ANALYZE, BUFFERS) {command.CommandText}";
        var lines = new List<string>();
        await using var reader = await explain.ExecuteReaderAsync(TestContext.Current.CancellationToken);
        while (await reader.ReadAsync(TestContext.Current.CancellationToken))
        {
            lines.Add(reader.GetString(0));
        }

        return string.Join('\n', lines);
    }

    public void OnNext(DiagnosticListener value)
    {
        if (value.Name == DbLoggerCategory.Name)
        {
            _subscriptions.Add(value.Subscribe(this));
        }
    }

    public void OnNext(KeyValuePair<string, object?> value)
    {
        if (value.Key == RelationalEventId.CommandExecuting.Name
            && value.Value is CommandEventData { Command: NpgsqlCommand command }
            && new NpgsqlConnectionStringBuilder(command.Connection!.ConnectionString).Port == _port)
        {
            // A copy cannot be used any more when it keeps a transaction that has ended.
            var copy = command.Clone();
            copy.Transaction = null;
            All.Add(copy);
        }
    }

    public void OnCompleted()
    {
    }

    public void OnError(Exception error)
    {
    }

    public void Dispose()
    {
        _subscriptions.ForEach(subscription => subscription.Dispose());
        All.ForEach(command => command.Dispose());
    }
}
