using System.ComponentModel.DataAnnotations;
using System.Text.Json.Nodes;
using DashStack.SocialChat.Domain.Profiles;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;

namespace DashStack.SocialChat.Api.OpenApi;

/// <summary>Adds what the framework cannot read from the types, so the frontend gets exact types from the document.</summary>
internal static class OpenApiContract
{
    private const string LanguageSchema = "Language";

    // Requests read these properties as text to report a wrong value, and languages are text everywhere.
    private static readonly Dictionary<string, string> SchemaByProperty = new()
    {
        ["nativeLanguages"] = LanguageSchema,
        ["learningLanguage"] = LanguageSchema,
        ["learningLevel"] = nameof(CefrLevel),
        ["interests"] = nameof(Interest),
    };

    public static void AddOpenApiContract(this IServiceCollection services) => services.AddOpenApi(options =>
    {
        options.AddSchemaTransformer(DescribeProperty);
        options.AddDocumentTransformer(UseSharedSchemas);
    });

    private static Task DescribeProperty(OpenApiSchema schema, OpenApiSchemaTransformerContext context, CancellationToken cancellationToken)
    {
        if (schema.Enum is { Count: > 0 })
        {
            schema.Type = JsonSchemaType.String;
        }

        // A required property is nullable only in C#, where null means that it is missing.
        if (context.JsonPropertyInfo?.AttributeProvider?.IsDefined(typeof(RequiredAttribute), inherit: false) == true)
        {
            schema.Type &= ~JsonSchemaType.Null;
        }

        return Task.CompletedTask;
    }

    private static Task UseSharedSchemas(OpenApiDocument document, OpenApiDocumentTransformerContext context, CancellationToken cancellationToken)
    {
        document.AddComponent(LanguageSchema, new OpenApiSchema
        {
            Type = JsonSchemaType.String,
            Description = "ISO 639-1 code.",
            Enum = [.. Languages.All.Select(code => (JsonNode)code)],
        });

        foreach (var properties in document.Components!.Schemas!.Values.Select(schema => schema.Properties).OfType<IDictionary<string, IOpenApiSchema>>())
        {
            foreach (var (property, schemaName) in SchemaByProperty.Where(entry => properties.ContainsKey(entry.Key)))
            {
                var reference = new OpenApiSchemaReference(schemaName, document);
                if (properties[property] is OpenApiSchema { Items: not null } list)
                {
                    list.Items = reference;
                }
                else
                {
                    properties[property] = reference;
                }
            }
        }

        return Task.CompletedTask;
    }
}
