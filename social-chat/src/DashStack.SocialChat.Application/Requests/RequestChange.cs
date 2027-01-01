using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Application.Requests;

internal static class RequestChange
{
    /// <summary>Applies an answer to the current state of a request, so parallel answers follow one another.</summary>
    /// <param name="requests">Where the request is.</param>
    /// <param name="id">The request.</param>
    /// <param name="userId">Who answers.</param>
    /// <param name="change">The rule. When it returns the same request, nothing is saved.</param>
    /// <param name="beforeSave">What else belongs to the transaction.</param>
    /// <param name="cancellationToken">Ends the work.</param>
    public static async Task<Result<ChatRequest>> ChangeAsync(
        this IRequestRepository requests,
        Guid id,
        string userId,
        Func<ChatRequest, Result<ChatRequest>> change,
        Func<ChatRequest, Task>? beforeSave,
        CancellationToken cancellationToken)
    {
        // A stranger must not make the two people wait.
        if (await requests.FindAsync(id, cancellationToken) is not { } found || !found.Involves(userId))
        {
            return new Failure(ErrorCode.NotFound);
        }

        await using var transaction = await requests.LockPairAsync(found.Pair, cancellationToken);
        if (await requests.FindAsync(id, cancellationToken) is not { } current)
        {
            return new Failure(ErrorCode.NotFound);
        }

        var result = change(current);
        if (!result.IsSuccess || result.Value == current)
        {
            return result;
        }

        if (beforeSave is not null)
        {
            await beforeSave(result.Value);
        }

        await requests.UpdateAsync(result.Value, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return result;
    }
}
