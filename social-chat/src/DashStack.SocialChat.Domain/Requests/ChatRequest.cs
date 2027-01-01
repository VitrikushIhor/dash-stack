using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Text;

namespace DashStack.SocialChat.Domain.Requests;

/// <summary>
/// A request to chat. The sender never learns that it was declined: for them it stays open until it expires, see
/// <see cref="StatusFor"/>.
/// </summary>
public sealed record ChatRequest
{
    public const int MinIntroLength = 10;
    public const int MaxIntroLength = 300;

    public static readonly TimeSpan Life = TimeSpan.FromDays(14);

    /// <summary>
    /// The time from one request to the next one to the same person. It counts from sending, whatever the answer was, so a
    /// decline looks like silence.
    /// </summary>
    public static readonly TimeSpan Wait = TimeSpan.FromDays(30);

    public required Guid Id { get; init; }

    public required string SenderId { get; init; }

    public required string RecipientId { get; init; }

    public required string Intro { get; init; }

    public required DateTimeOffset SentAt { get; init; }

    public required DateTimeOffset ExpiresAt { get; init; }

    /// <summary>As it is stored: it can be PENDING after the end, and it tells a decline. People get <see cref="StatusFor"/>.</summary>
    public required RequestStatus Status { get; init; }

    /// <summary>The chat that accepting opened. Only for ACCEPTED.</summary>
    public Guid? ConversationId { get; init; }

    public UserPair Pair => UserPair.Of(SenderId, RecipientId);

    /// <summary>Checks every field, so the dialog can show all errors at once.</summary>
    public static Result<ChatRequest> Create(string senderId, ChatRequestDraft draft, DateTimeOffset now)
    {
        var errors = new List<FieldError>();
        var intro = draft.Intro?.Trim() ?? "";

        Check(nameof(draft.RecipientId), CheckRecipient(draft.RecipientId, senderId));
        Check(nameof(draft.Intro), CheckIntro(intro));
        if (errors is not [])
        {
            return new Failure(ErrorCode.ValidationFailed, errors);
        }

        // The database has no smaller unit, so the answer and a later read show the same time.
        var sentAt = now.AddTicks(-(now.Ticks % TimeSpan.TicksPerMicrosecond));
        return new ChatRequest
        {
            Id = Guid.CreateVersion7(now),
            SenderId = senderId,
            RecipientId = draft.RecipientId!,
            Intro = intro,
            SentAt = sentAt,
            ExpiresAt = sentAt + Life,
            Status = RequestStatus.Pending,
        };

        void Check(string field, FieldErrorReason? reason)
        {
            if (reason is not null)
            {
                errors.Add(new FieldError(field, reason.Value));
            }
        }
    }

    public bool Involves(string userId) => userId == SenderId || userId == RecipientId;

    public RequestBox BoxOf(string userId) => userId == RecipientId ? RequestBox.Incoming : RequestBox.Outgoing;

    /// <summary>What this person may know. Expiry needs no background job, and the sender sees a decline as no answer.</summary>
    public RequestStatus StatusFor(string userId, DateTimeOffset now)
    {
        var status = Status == RequestStatus.Declined && userId == SenderId ? RequestStatus.Pending : Status;
        return status == RequestStatus.Pending && now >= ExpiresAt ? RequestStatus.Expired : status;
    }

    public bool IsOpenFor(string userId, DateTimeOffset now) => StatusFor(userId, now) == RequestStatus.Pending;

    /// <summary>Accepting again changes nothing and keeps the first conversation.</summary>
    public Result<ChatRequest> Accept(string userId, Guid conversationId, DateTimeOffset now)
    {
        var accepted = Answer(userId, RequestBox.Incoming, RequestStatus.Accepted, now);
        return accepted.IsSuccess && accepted.Value.ConversationId is null
            ? accepted.Value with { ConversationId = conversationId }
            : accepted;
    }

    public Result<ChatRequest> Decline(string userId, DateTimeOffset now) =>
        Answer(userId, RequestBox.Incoming, RequestStatus.Declined, now);

    /// <summary>Works on a declined request like on an open one. Otherwise the sender could find out about the decline.</summary>
    public Result<ChatRequest> Cancel(string userId, DateTimeOffset now) =>
        Answer(userId, RequestBox.Outgoing, RequestStatus.Cancelled, now);

    // The same answer twice is fine, for example after a lost response.
    private Result<ChatRequest> Answer(string userId, RequestBox box, RequestStatus answer, DateTimeOffset now)
    {
        if (!Involves(userId))
        {
            return new Failure(ErrorCode.NotFound);
        }

        // Does not look at the state, so trying it tells the sender nothing.
        if (BoxOf(userId) != box)
        {
            return new Failure(ErrorCode.NotAllowed);
        }

        var status = StatusFor(userId, now);
        if (status == answer)
        {
            return this;
        }

        return status == RequestStatus.Pending
            ? this with { Status = answer }
            : new Failure(ErrorCode.NoLongerActive) { Status = status };
    }

    private static FieldErrorReason? CheckRecipient(string? recipientId, string senderId)
    {
        if (string.IsNullOrWhiteSpace(recipientId))
        {
            return FieldErrorReason.Required;
        }

        // PostgreSQL cannot store a NUL character, and no ID has any control character.
        return recipientId == senderId || recipientId.Any(char.IsControl) ? FieldErrorReason.NotSupported : null;
    }

    private static FieldErrorReason? CheckIntro(string intro)
    {
        if (!UserText.IsVisible(intro))
        {
            return FieldErrorReason.Required;
        }

        return UserText.Length(intro) < MinIntroLength ? FieldErrorReason.TooShort : UserText.CheckText(intro, MaxIntroLength);
    }
}
