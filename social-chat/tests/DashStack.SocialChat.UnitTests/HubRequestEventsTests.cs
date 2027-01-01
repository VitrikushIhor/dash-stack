using System.Diagnostics;
using DashStack.SocialChat.Api.Hubs;
using DashStack.SocialChat.Api.Requests;
using DashStack.SocialChat.Application.Profiles;
using DashStack.SocialChat.Application.Requests;
using DashStack.SocialChat.Domain.Profiles;
using DashStack.SocialChat.Domain.Requests;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Logging;

namespace DashStack.SocialChat.UnitTests;

public sealed class HubRequestEventsTests
{
    private const string Secret = "do-not-log-me";

    private static readonly RequestView Request = new(
        Guid.NewGuid(),
        RequestBox.Incoming,
        new PublicProfile("anna", Secret, null, null, ["en"], "uk", CefrLevel.A1, []),
        Secret,
        DateTimeOffset.UnixEpoch,
        DateTimeOffset.UnixEpoch);

    private readonly ListLogger _logs = new();

    [Fact]
    public async Task Failed_broadcast_is_a_warning_without_text()
    {
        await EventsWith(() => Task.FromException(new InvalidOperationException(Secret))).RequestReceivedAsync("ben", Request);

        var log = Assert.Single(_logs.Lines);
        Assert.Contains(Request.Id.ToString(), log, StringComparison.Ordinal);
        Assert.DoesNotContain(Secret, log, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Broadcast_that_throws_at_once_does_not_fail_the_request()
    {
        await EventsWith(() => throw new InvalidOperationException(Secret)).RequestReceivedAsync("ben", Request);

        Assert.Single(_logs.Lines);
    }

    [Fact(Timeout = 20_000)]
    public async Task Tab_that_does_not_read_holds_the_request_only_for_a_moment()
    {
        var start = Stopwatch.GetTimestamp();

        await EventsWith(() => new TaskCompletionSource().Task).RequestReceivedAsync("ben", Request)
            .WaitAsync(TestContext.Current.CancellationToken);

        Assert.True(Stopwatch.GetElapsedTime(start) > TimeSpan.FromSeconds(1));
        Assert.Single(_logs.Lines);
    }

    private HubRequestEvents EventsWith(Func<Task> send) => new(new FakeHub(send), _logs);

    private sealed class FakeHub(Func<Task> send) : IHubContext<ChatHub>, IHubClients, IClientProxy
    {
        public IHubClients Clients => this;

        public IGroupManager Groups => throw new NotSupportedException();

        public IClientProxy All => throw new NotSupportedException();

        public IClientProxy User(string userId) => this;

        public Task SendCoreAsync(string method, object?[] args, CancellationToken cancellationToken = default) => send();

        public IClientProxy AllExcept(IReadOnlyList<string> excludedConnectionIds) => throw new NotSupportedException();

        public IClientProxy Client(string connectionId) => throw new NotSupportedException();

        IClientProxy IHubClients<IClientProxy>.Clients(IReadOnlyList<string> connectionIds) => throw new NotSupportedException();

        public IClientProxy Group(string groupName) => throw new NotSupportedException();

        public IClientProxy GroupExcept(string groupName, IReadOnlyList<string> excludedConnectionIds) => throw new NotSupportedException();

        IClientProxy IHubClients<IClientProxy>.Groups(IReadOnlyList<string> groupNames) => throw new NotSupportedException();

        public IClientProxy Users(IReadOnlyList<string> userIds) => throw new NotSupportedException();
    }

    private sealed class ListLogger : ILogger<HubRequestEvents>
    {
        public List<string> Lines { get; } = [];

        public IDisposable? BeginScope<TState>(TState state)
            where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
            Lines.Add($"{formatter(state, exception)} {exception}");
    }
}
