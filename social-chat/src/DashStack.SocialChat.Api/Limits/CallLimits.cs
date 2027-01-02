using System.Threading.RateLimiting;
using DashStack.SocialChat.Api.Authentication;
using DashStack.SocialChat.Api.Errors;
using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Groups;
using DashStack.SocialChat.Domain.Requests;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;

namespace DashStack.SocialChat.Api.Limits;

/// <summary>
/// Limits of calls per person and minute. They are in the memory of one instance: with several instances, a person gets
/// the limit on each of them.
/// </summary>
internal static class CallLimits
{
    public const string Searches = "searches";
    public const string ProfileSaves = "profile-saves";
    public const string RequestAttempts = "request-attempts";
    public const string GroupChanges = "group-changes";

    private static readonly TimeSpan Window = TimeSpan.FromMinutes(1);

    public static void AddLimits(this IServiceCollection services)
    {
        services.AddOptions<LimitOptions>()
            .BindConfiguration(LimitOptions.SectionName)
            .Validate(options => options.IsValid(), $"Every value in '{LimitOptions.SectionName}' must be greater than 0, and {nameof(LimitOptions.PeoplePerGroup)} greater than 1.");
        services.AddSingleton(provider => new DailyRequestLimit(provider.GetRequiredService<IOptions<LimitOptions>>().Value.RequestsPerDay));
        services.AddSingleton(provider =>
        {
            var limits = provider.GetRequiredService<IOptions<LimitOptions>>().Value;
            return new GroupLimits(limits.PeoplePerGroup, limits.GroupsPerDay, limits.GroupInvitesPerDay);
        });
        services.AddSingleton<IMessageLimits, MessageLimits>();

        services.AddRateLimiter(options => options.OnRejected = RejectAsync);
        services.AddOptions<RateLimiterOptions>().Configure<IOptions<LimitOptions>, TimeProvider>((options, limits, time) =>
        {
            Add(Searches, limits.Value.SearchesPerMinute);
            Add(ProfileSaves, limits.Value.ProfileSavesPerMinute);
            Add(RequestAttempts, limits.Value.RequestAttemptsPerMinute);
            Add(GroupChanges, limits.Value.GroupChangesPerMinute);

            void Add(string name, int limit) => options.AddPolicy(name, context => RateLimitPartition.Get(
                context.User.GetCurrentUser().Id,
                _ => new RecentCallLimiter(limit, Window, time)));
        });
    }

    /// <summary>Counts every call of the endpoint, also one that fails later.</summary>
    public static RouteHandlerBuilder LimitCalls(this RouteHandlerBuilder endpoint, string limit) =>
        endpoint.RequireRateLimiting(limit).ProducesErrors(ErrorCode.RateLimited);

    private static async ValueTask RejectAsync(OnRejectedContext rejected, CancellationToken cancellationToken)
    {
        var context = rejected.HttpContext;
        if (!rejected.Lease.TryGetMetadata(MetadataName.RetryAfter, out var wait))
        {
            throw new InvalidOperationException("The limiter did not say when the next call works.");
        }

        var now = context.RequestServices.GetRequiredService<TimeProvider>().GetUtcNow();
        await new Failure(ErrorCode.RateLimited) { NextAttemptAt = now + wait }.ToProblem(context).ExecuteAsync(context);
    }
}
