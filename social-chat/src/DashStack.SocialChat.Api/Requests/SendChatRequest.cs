using System.ComponentModel;
using System.ComponentModel.DataAnnotations;
using DashStack.SocialChat.Domain.Requests;

namespace DashStack.SocialChat.Api.Requests;

// Every property accepts null and any text, so ChatRequest.Create can name each wrong field. The attributes only describe
// the contract in the OpenAPI document.
/// <summary>A new request to another person.</summary>
internal sealed record SendChatRequest
{
    [Required]
    [Description("Who gets the request.")]
    public string? RecipientId { get; init; }

    [Required, MinLength(ChatRequest.MinIntroLength), MaxLength(ChatRequest.MaxIntroLength)]
    [Description("Spaces around it are removed. The length is in Unicode characters.")]
    public string? Intro { get; init; }

    public ChatRequestDraft ToDraft() => new() { RecipientId = RecipientId, Intro = Intro };
}
