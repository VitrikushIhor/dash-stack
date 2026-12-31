using System.Runtime.CompilerServices;
using System.Xml.Linq;

namespace DashStack.SocialChat.ArchitectureTests;

/// <summary>
/// Reads the project files instead of the compiled layers. A reference from an inner layer to an outer one
/// is a cycle that does not compile, and the compiler drops references that no code uses yet.
/// </summary>
public sealed class LayerDependencyTests
{
    private const string Prefix = "DashStack.SocialChat.";
    private static readonly string ServiceRoot = FindServiceRoot();

    [Theory]
    [InlineData("Domain")]
    [InlineData("Application", "Domain")]
    [InlineData("Infrastructure", "Application", "Domain")]
    [InlineData("Api", "Application", "Domain", "Infrastructure")]
    public void Layer_references_only_inner_layers(string layer, params string[] allowedLayers)
    {
        var references = GetItems(layer, "ProjectReference")
            .Select(path => Path.GetFileNameWithoutExtension(path.Replace('\\', '/')));

        Assert.Empty(references.Except(allowedLayers.Select(allowed => Prefix + allowed)));
    }

    [Theory]
    [InlineData("PackageReference")]
    [InlineData("GlobalPackageReference")]
    [InlineData("FrameworkReference")]
    [InlineData("Reference")]
    public void Domain_has_no_external_references(string itemType)
    {
        Assert.Empty(GetItems("Domain", itemType));
    }

    [Fact]
    public void Application_does_not_reference_the_database_or_the_web_framework()
    {
        string[] forbidden = ["Microsoft.EntityFrameworkCore", "Npgsql", "Microsoft.AspNetCore"];

        var references = GetItems("Application", "PackageReference")
            .Concat(GetItems("Application", "FrameworkReference"))
            .Concat(GetItems("Application", "Reference"));

        Assert.DoesNotContain(references, reference => forbidden.Any(
            name => reference.StartsWith(name, StringComparison.OrdinalIgnoreCase)));
    }

    [Theory]
    [InlineData("Domain", "Microsoft.NET.Sdk")]
    [InlineData("Application", "Microsoft.NET.Sdk")]
    [InlineData("Infrastructure", "Microsoft.NET.Sdk")]
    public void Only_the_api_uses_the_web_sdk(string layer, string sdk)
    {
        Assert.Equal(sdk, XDocument.Load(ProjectFile(layer)).Root?.Attribute("Sdk")?.Value);
    }

    [Fact]
    public void Api_uses_infrastructure_only_to_register_services()
    {
        var apiDirectory = Path.GetDirectoryName(ProjectFile("Api"))!;

        var files = Directory.EnumerateFiles(apiDirectory, "*.cs", SearchOption.AllDirectories)
            .Select(file => Path.GetRelativePath(apiDirectory, file))
            .Where(file => !file.StartsWith("bin", StringComparison.Ordinal) && !file.StartsWith("obj", StringComparison.Ordinal))
            .Where(file => File.ReadAllText(Path.Combine(apiDirectory, file)).Contains(Prefix + "Infrastructure", StringComparison.Ordinal));

        Assert.Equal(["Program.cs"], files);
    }

    private static string ProjectFile(string layer) =>
        Path.Combine(ServiceRoot, "src", Prefix + layer, $"{Prefix}{layer}.csproj");

    private static List<string> GetItems(string layer, string itemType)
    {
        var projectFile = ProjectFile(layer);

        return [.. SharedBuildFiles(projectFile)
            .Prepend(projectFile)
            .SelectMany(file => XDocument.Load(file).Descendants(itemType))
            .Select(item => item.Attribute("Include")?.Value)
            .OfType<string>()];
    }

    private static IEnumerable<string> SharedBuildFiles(string projectFile)
    {
        string[] names = ["Directory.Build.props", "Directory.Build.targets", "Directory.Packages.props"];

        for (var directory = Path.GetDirectoryName(projectFile)!;
             directory.StartsWith(ServiceRoot, StringComparison.Ordinal);
             directory = Path.GetDirectoryName(directory)!)
        {
            foreach (var file in names.Select(name => Path.Combine(directory, name)).Where(File.Exists))
            {
                yield return file;
            }
        }
    }

    private static string FindServiceRoot([CallerFilePath] string thisFile = "")
    {
        var directory = Path.GetDirectoryName(thisFile);
        while (directory is not null && !File.Exists(Path.Combine(directory, "global.json")))
        {
            directory = Path.GetDirectoryName(directory);
        }

        return directory ?? throw new InvalidOperationException("The social-chat folder was not found.");
    }
}
