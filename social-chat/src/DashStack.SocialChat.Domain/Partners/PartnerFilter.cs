using DashStack.SocialChat.Domain.Errors;
using DashStack.SocialChat.Domain.Profiles;

namespace DashStack.SocialChat.Domain.Partners;

/// <summary>Whom a person looks for: speakers of a language, maybe with a level in it and with an interest.</summary>
public sealed record PartnerFilter(Speakers Speakers, string Language, CefrLevel? Level, Interest? Interest)
{
    /// <summary>Checks every field, so the client gets all errors at once.</summary>
    public static Result<PartnerFilter> Create(PartnerFilterDraft draft)
    {
        var errors = new List<FieldError>();

        var speakers = Read(nameof(draft.Speakers), draft.Speakers, SpeakersCode.Parse) ?? Speakers.Native;
        var language = ReadText(nameof(draft.Language), draft.Language);
        if (language is null)
        {
            AddOnce(nameof(draft.Language), FieldErrorReason.Required);
        }
        else if (!Languages.Contains(language))
        {
            AddOnce(nameof(draft.Language), FieldErrorReason.NotSupported);
        }

        var level = Read(nameof(draft.Level), draft.Level, ParseCode<CefrLevel>);
        var interest = Read(nameof(draft.Interest), draft.Interest, ParseCode<Interest>);

        // A native speaker has no level. Without this error the filter would silently do nothing. Wrong speakers are an
        // error of their own.
        if (level is not null && speakers == Speakers.Native && !HasError(nameof(draft.Speakers)))
        {
            AddOnce(nameof(draft.Level), FieldErrorReason.NotSupported);
        }

        return errors is [] ? new PartnerFilter(speakers, language!, level, interest) : new Failure(ErrorCode.ValidationFailed, errors);

        TCode? Read<TCode>(string field, IReadOnlyList<string?> values, Func<string, TCode?> parse)
            where TCode : struct
        {
            if (ReadText(field, values) is not { } text)
            {
                return null;
            }

            var code = parse(text);
            if (code is null)
            {
                AddOnce(field, FieldErrorReason.NotSupported);
            }

            return code;
        }

        string? ReadText(string field, IReadOnlyList<string?> values)
        {
            if (values.Count > 1)
            {
                AddOnce(field, FieldErrorReason.TooMany);
                return null;
            }

            return values is [{ } value] && !string.IsNullOrWhiteSpace(value) ? value : null;
        }

        void AddOnce(string field, FieldErrorReason reason)
        {
            if (!HasError(field))
            {
                errors.Add(new FieldError(field, reason));
            }
        }

        bool HasError(string field) => errors.Exists(error => error.Field == field);
    }

    private static TEnum? ParseCode<TEnum>(string text)
        where TEnum : struct, Enum => EnumCode.TryParse<TEnum>(text, out var code) ? code : null;
}
