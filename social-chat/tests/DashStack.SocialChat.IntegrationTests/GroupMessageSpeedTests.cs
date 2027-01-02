using System.Collections.Concurrent;
using System.Diagnostics;
using System.Text.Json.Nodes;
using System.Threading.Channels;
using Microsoft.AspNetCore.SignalR.Client;

namespace DashStack.SocialChat.IntegrationTests;

/// <summary>
/// How long a text takes from the sender to every member of a full group. Runs only on request, because the time depends on the
/// machine; the command is in the README.
/// </summary>
public sealed class GroupMessageSpeedTests(PostgresServer server, CoreApi coreApi, ITestOutputHelper output)
    : GroupTestBase(server, coreApi), IClassFixture<PostgresServer>, IClassFixture<CoreApi>
{
    private const double LimitMs = 300;

    /// <summary>§0.6 of the backlog: an app marks a chat as read at once, and then at most once in this time.</summary>
    private static readonly TimeSpan MarkInterval = TimeSpan.FromSeconds(1);

    private static readonly string[] People = [.. Enumerable.Range(1, 50).Select(number => $"person-{number}")];

    /// <summary>The detailed logs of other tests would take most of the time.</summary>
    private protected override Dictionary<string, string>? Settings => new(base.Settings!)
    {
        ["Logging:LogLevel:Default"] = "Warning",
        ["Logging:LogLevel:Microsoft.AspNetCore"] = "Warning",
        ["Logging:LogLevel:Microsoft.EntityFrameworkCore.Database.Command"] = "Warning",
    };

    [Fact(Explicit = true)]
    public async Task Text_reaches_50_connected_members_in_less_than_300_ms()
    {
        await SavePeopleAsync(People);
        var group = await StoreGroupAsync(Title, [.. People.Select(person => (person, 0))]);
        var members = new List<Member>();
        foreach (var person in People)
        {
            members.Add(await Member.OpenAsync(Api, CoreApi.Key.Sign(new() { UserId = person, Life = TimeSpan.FromHours(1) })));
        }

        await MeasureAsync(group, members, senders: 5, rounds: 10, pause: TimeSpan.Zero, Reading.EachMessage);

        var second = TimeSpan.FromSeconds(1);
        var slowest = 0.0;
        foreach (var reading in Enum.GetValues<Reading>())
        {
            foreach (var (senders, rounds, pause) in new[] { (1, 100, second / 20), (5, 40, second / 10), (50, 10, second) })
            {
                var times = await MeasureAsync(group, members, senders, rounds, pause, reading);
                // No app does the last one. It only shows how far the service is from its end.
                slowest = reading == Reading.EachMessage ? slowest : Math.Max(slowest, times.P95);
                output.WriteLine($"{senders} senders, {rounds} rounds, reading {reading}: {times}");
            }
        }

        foreach (var member in members)
        {
            await member.Connection.DisposeAsync();
        }

        Assert.InRange(slowest, 0, LimitMs);
    }

    /// <summary>In each round all senders write at the same moment. The next round starts after a pause, like people who read first.</summary>
    private static async Task<Times> MeasureAsync(string group, List<Member> members, int senders, int rounds, TimeSpan pause, Reading reading)
    {
        var sentAt = new ConcurrentDictionary<string, long>();
        var times = new ConcurrentQueue<double>();
        var marks = new ConcurrentQueue<Task>();
        using var measured = CancellationTokenSource.CreateLinkedTokenSource(Cancellation);
        foreach (var member in members)
        {
            var seen = Channel.CreateBounded<long>(new BoundedChannelOptions(1) { FullMode = BoundedChannelFullMode.DropOldest });
            if (reading == Reading.LikeTheApp)
            {
                marks.Enqueue(MarkLikeTheAppAsync(member, seen.Reader));
            }

            member.OnMessage = message =>
            {
                times.Enqueue(Stopwatch.GetElapsedTime(sentAt[(string)message["clientMessageId"]!]).TotalMilliseconds);
                seen.Writer.TryWrite((long)message["seq"]!);
                if (reading == Reading.EachMessage)
                {
                    marks.Enqueue(MarkAsync(member, (long)message["seq"]!));
                }
            };
        }

        var start = Stopwatch.GetTimestamp();
        for (var round = 0; round < rounds; round++)
        {
            await Task.WhenAll(members.Take(senders).Select(member => SendAsync(member, $"Message {round}")));
            await Task.Delay(pause, Cancellation);
        }

        var expected = senders * rounds * members.Count;
        await WaitAsync(() => times.Count >= expected);
        await measured.CancelAsync();
        await Task.WhenAll(marks);
        var seconds = Stopwatch.GetElapsedTime(start).TotalSeconds;
        Assert.Equal(expected, times.Count);
        double[] sorted = [.. times.Order()];
        return new Times(
            sorted[sorted.Length / 2],
            sorted[(int)Math.Ceiling(sorted.Length * 0.95) - 1],
            sorted[(int)Math.Ceiling(sorted.Length * 0.99) - 1],
            sorted[^1],
            sorted.Length,
            senders * rounds / seconds);

        async Task SendAsync(Member member, string body)
        {
            var id = ChatTab.NewId();
            sentAt[id] = Stopwatch.GetTimestamp();
            var reply = await member.Connection.InvokeAsync<JsonNode>("SendMessage", new { conversationId = group, clientMessageId = id, body }, Cancellation);
            Assert.Null(reply["error"]);
        }

        async Task MarkLikeTheAppAsync(Member member, ChannelReader<long> seen)
        {
            try
            {
                await foreach (var seq in seen.ReadAllAsync(measured.Token))
                {
                    await MarkAsync(member, seq);
                    await Task.Delay(MarkInterval, measured.Token);
                }
            }
            catch (OperationCanceledException) when (!Cancellation.IsCancellationRequested)
            {
                // Everyone has every message.
            }
        }

        async Task MarkAsync(Member member, long seq)
        {
            var reply = await member.Connection.InvokeAsync<JsonNode>("MarkRead", new { conversationId = group, seq }, Cancellation);
            Assert.Null(reply["error"]);
        }
    }

    private enum Reading
    {
        Nobody,
        LikeTheApp,
        EachMessage,
    }

    private sealed class Member(HubConnection connection)
    {
        public HubConnection Connection => connection;

        public Action<JsonNode>? OnMessage { get; set; }

        public static async Task<Member> OpenAsync(SocialChatApi api, string token)
        {
            var member = new Member(api.CreateHubConnection(token));
            member.Connection.On<JsonNode>("MessageCreated", message => member.OnMessage?.Invoke(message));
            await member.Connection.StartAsync(Cancellation);
            await member.Connection.InvokeAsync<JsonNode>("Ping", "registered", Cancellation);
            return member;
        }
    }

    private sealed record Times(double P50, double P95, double P99, double Max, int Received, double PerSecond)
    {
        public override string ToString() => FormattableString.Invariant(
            $"p50 {P50:F0} ms, p95 {P95:F0} ms, p99 {P99:F0} ms, max {Max:F0} ms, {Received} received, {PerSecond:F0} texts a second");
    }
}
