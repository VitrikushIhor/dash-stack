using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.Reflection;
using System.Text.Json.Nodes;
using DashStack.SocialChat.Domain;
using DashStack.SocialChat.Domain.Profiles;
using Microsoft.AspNetCore.Mvc.ApiExplorer;
using Microsoft.AspNetCore.Mvc.Infrastructure;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.Extensions.Primitives;
using Microsoft.OpenApi;

namespace DashStack.SocialChat.Api.OpenApi;

/// <summary>Adds what the framework cannot read from the types, so the frontend gets exact types from the document.</summary>
internal static class OpenApiContract
{
    // Metadata of a schema is not written to the document.
    private const string ListKey = "code-of";

    public static void AddOpenApiContract(this IServiceCollection services) => services.AddOpenApi(options =>
    {
        options.AddSchemaTransformer(DescribeProperty);
        options.AddOperationTransformer(DescribeQueryAsync);
        options.AddOperationTransformer(DescribeRetryAfter);
        options.AddDocumentTransformer(UseSharedSchemasAsync);
    });

    private static Task DescribeProperty(OpenApiSchema schema, OpenApiSchemaTransformerContext context, CancellationToken cancellationToken)
    {
        if (schema.Enum is { Count: > 0 })
        {
            schema.Type = JsonSchemaType.String;
            // A nullable property adds null to the list that every property of the enum shares. It also says null by itself.
            schema.Enum = [.. schema.Enum.OfType<JsonNode>()];
        }

        var property = context.JsonPropertyInfo?.AttributeProvider as MemberInfo;

        // A required property is nullable only in C#, where null means that it is missing.
        if (property?.IsDefined(typeof(RequiredAttribute)) == true)
        {
            schema.Type &= ~JsonSchemaType.Null;
        }

        if (property?.GetCustomAttribute<CodeOfAttribute>() is { } codes)
        {
            schema.Metadata ??= new Dictionary<string, object>();
            schema.Metadata[ListKey] = codes.List;
        }

        return Task.CompletedTask;
    }

    // A parameter of StringValues looks like a required list, but it only keeps repeated values apart to reject them.
    private static async Task DescribeQueryAsync(
        OpenApiOperation operation,
        OpenApiOperationTransformerContext context,
        CancellationToken cancellationToken)
    {
        foreach (var description in context.Description.ParameterDescriptions.Where(parameter => parameter.Type == typeof(StringValues?)))
        {
            var parameter = (OpenApiParameter)operation.Parameters!.Single(parameter => parameter.Name == description.Name);
            var attributes = ((IParameterInfoParameterDescriptor)description.ParameterDescriptor).ParameterInfo;

            parameter.Required = attributes.IsDefined(typeof(RequiredAttribute));
            parameter.Schema = attributes.GetCustomAttribute<CodeOfAttribute>() is { } codes
                ? await ShareAsync(codes.List, context.Document!, context.GetOrCreateSchemaAsync, cancellationToken)
                : CreateQuerySchema(attributes);
        }
    }

    private static OpenApiSchema CreateQuerySchema(ParameterInfo attributes)
    {
        if (attributes.GetCustomAttribute<WholeNumberAttribute>() is { } number)
        {
            return new OpenApiSchema
            {
                Type = JsonSchemaType.Integer,
                Format = "int64",
                Minimum = number.Minimum.ToString(CultureInfo.InvariantCulture),
            };
        }

        return new OpenApiSchema
        {
            Type = JsonSchemaType.String,
            Enum = attributes.GetCustomAttribute<AllowedValuesAttribute>()?.Values.Select(value => (JsonNode)(string)value!).ToList(),
        };
    }

    private static Task DescribeRetryAfter(OpenApiOperation operation, OpenApiOperationTransformerContext context, CancellationToken cancellationToken)
    {
        if (operation.Responses?.GetValueOrDefault("429") is OpenApiResponse response)
        {
            response.Headers = new Dictionary<string, IOpenApiHeader>
            {
                ["Retry-After"] = new OpenApiHeader
                {
                    Required = true,
                    Description = "Seconds until nextAttemptAt, rounded up.",
                    Schema = new OpenApiSchema { Type = JsonSchemaType.Integer },
                },
            };
        }

        return Task.CompletedTask;
    }

    // The framework replaces a reference that a schema transformer sets with a copy of the schema, so this is a second step.
    private static async Task UseSharedSchemasAsync(
        OpenApiDocument document,
        OpenApiDocumentTransformerContext context,
        CancellationToken cancellationToken)
    {
        // Copies of the lists, because the loop changes both.
        foreach (var properties in document.Components!.Schemas!.Values.Select(schema => schema.Properties).OfType<IDictionary<string, IOpenApiSchema>>().ToList())
        {
            foreach (var (name, value) in properties.ToList())
            {
                if (value is OpenApiSchema schema && schema.Metadata?.TryGetValue(ListKey, out var list) == true)
                {
                    properties[name] = UseReference(schema, await ShareAsync((Type)list, document, context.GetOrCreateSchemaAsync, cancellationToken));
                }
            }
        }
    }

    private static IOpenApiSchema UseReference(OpenApiSchema property, OpenApiSchemaReference reference)
    {
        if (property.Items is not null)
        {
            property.Items = reference;
            return property;
        }

        return property.Type?.HasFlag(JsonSchemaType.Null) == true
            ? new OpenApiSchema { OneOf = [new OpenApiSchema { Type = JsonSchemaType.Null }, reference], Description = property.Description }
            : reference;
    }

    private static async Task<OpenApiSchemaReference> ShareAsync(
        Type list,
        OpenApiDocument document,
        Func<Type, ApiParameterDescription?, CancellationToken, Task<OpenApiSchema>> createSchemaAsync,
        CancellationToken cancellationToken)
    {
        var isLanguage = list == typeof(Languages);
        var name = isLanguage ? "Language" : list.Name;
        if (document.Components?.Schemas?.ContainsKey(name) != true)
        {
            document.AddComponent(name, isLanguage
                ? new OpenApiSchema
                {
                    Type = JsonSchemaType.String,
                    Description = "ISO 639-1 code.",
                    Enum = [.. Languages.All.Select(code => (JsonNode)code)],
                }
                : await createSchemaAsync(list, null, cancellationToken));
        }

        return new OpenApiSchemaReference(name, document);
    }
}
