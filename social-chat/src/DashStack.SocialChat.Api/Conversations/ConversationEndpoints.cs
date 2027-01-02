using DashStack.SocialChat.Api.Authentication;
using DashStack.SocialChat.Api.Errors;
using DashStack.SocialChat.Application.Conversations;
using DashStack.SocialChat.Domain.Errors;
using Microsoft.AspNetCore.Http.HttpResults;

namespace DashStack.SocialChat.Api.Conversations;

internal static class ConversationEndpoints
{
    public static void AddConversations(this IServiceCollection services)
    {
        services.AddScoped<GetConversationsHandler>();
        services.AddScoped<GetConversationHandler>();
        services.AddScoped<GetMessagesHandler>();
        services.AddScoped<SendMessageHandler>();
        services.AddScoped<MarkReadHandler>();
        services.AddSingleton<IMessageEvents, HubMessageEvents>();
    }

    public static void MapConversationEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var conversations = endpoints.MapGroup("/v1/conversations")
            .WithTags("Conversations")
            .ProducesErrors(ErrorCode.Unauthenticated, ErrorCode.InternalError);

        conversations.MapGet("", ListAsync)
            .WithName("GetConversations")
            .WithSummary("My chats")
            .WithDescription(
                $"Pages of {GetConversationsHandler.PageSize}, the chat with the latest message first. A chat that gets a message while I "
                + "read the pages moves to the first one, so it can be missing in the next pages but is never there twice.")
            .ProducesErrors(ErrorCode.ValidationFailed);

        conversations.MapGet("/{id:guid}", GetAsync)
            .WithName("GetConversation")
            .WithSummary("One of my chats")
            .WithDescription("The same as in the list. 404 NOT_FOUND: there is no such chat, or I am not a member.")
            .ProducesErrors(ErrorCode.NotFound);

        conversations.MapGet("/{id:guid}/messages", ListMessagesAsync)
            .WithName("GetMessages")
            .WithSummary("History of a chat")
            .WithDescription(
                $"Pages of {GetMessagesHandler.PageSize}, always the oldest message first. Without parameters: the newest messages. "
                + "404 NOT_FOUND: there is no such chat, or I am not a member.")
            .ProducesErrors(ErrorCode.ValidationFailed, ErrorCode.NotFound);
    }

    private static async Task<Results<Ok<ConversationPage>, ProblemHttpResult>> ListAsync(
        HttpContext context,
        [AsParameters] ConversationListRequest request,
        GetConversationsHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), request.ToQuery(), cancellationToken);
        return result.IsSuccess ? TypedResults.Ok(result.Value) : result.Failure.ToProblem(context);
    }

    private static async Task<Results<Ok<ConversationView>, ProblemHttpResult>> GetAsync(
        HttpContext context,
        Guid id,
        GetConversationHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), id, cancellationToken);
        return result.IsSuccess ? TypedResults.Ok(result.Value) : result.Failure.ToProblem(context);
    }

    private static async Task<Results<Ok<MessagePage>, ProblemHttpResult>> ListMessagesAsync(
        HttpContext context,
        Guid id,
        [AsParameters] MessageListRequest request,
        GetMessagesHandler handler,
        CancellationToken cancellationToken)
    {
        var result = await handler.HandleAsync(context.User.GetCurrentUser(), id, request.ToQuery(), cancellationToken);
        return result.IsSuccess ? TypedResults.Ok(result.Value) : result.Failure.ToProblem(context);
    }
}
