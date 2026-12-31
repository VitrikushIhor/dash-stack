using System.Runtime.CompilerServices;

namespace DashStack.SocialChat.ArchitectureTests;

public sealed class LayerDependencyTests
{
    private const string Prefix = "DashStack.SocialChat.";
    private const string BaseFramework = "Microsoft.NETCore.App";

    private static readonly string[] ExternalItemTypes =
        ["PackageReference", "GlobalPackageReference", "FrameworkReference", "Reference"];

    // Before adding a package, check that nothing it brings in is EF Core, a database driver or ASP.NET Core.
    private static readonly string[] AllowedApplicationPackages = [];

    private static readonly string SourceRoot = FindSourceRoot();

    [Theory]
    [InlineData("Domain")]
    [InlineData("Application", "Domain")]
    [InlineData("Infrastructure", "Application", "Domain")]
    [InlineData("Api", "Application", "Domain", "Infrastructure")]
    public async Task Layer_references_only_inner_layers(string layer, params string[] allowedLayers)
    {
        var project = await LoadAsync(layer);

        var references = project.GetItems("ProjectReference")
            .Select(path => Path.GetFileNameWithoutExtension(path.Replace('\\', '/')));

        Assert.Empty(references.Except(allowedLayers.Select(allowed => Prefix + allowed)));
    }

    [Fact]
    public async Task Domain_has_no_external_references()
    {
        Assert.Empty(ExternalReferences(await LoadAsync("Domain")));
    }

    [Fact]
    public async Task Application_references_only_allowed_packages()
    {
        Assert.Empty(ExternalReferences(await LoadAsync("Application")).Except(AllowedApplicationPackages));
    }

    [Theory]
    [InlineData("Domain")]
    [InlineData("Application")]
    [InlineData("Infrastructure")]
    public async Task Only_the_api_uses_the_web_sdk(string layer)
    {
        Assert.False((await LoadAsync(layer)).UsesWebSdk);
    }

    [Fact]
    public void Api_uses_infrastructure_only_to_register_services()
    {
        var apiDirectory = Path.Combine(SourceRoot, Prefix + "Api");

        var files = Directory.EnumerateFiles(apiDirectory, "*.cs", SearchOption.AllDirectories)
            .Select(file => Path.GetRelativePath(apiDirectory, file))
            .Where(file => !file.StartsWith("bin", StringComparison.Ordinal) && !file.StartsWith("obj", StringComparison.Ordinal))
            .Where(file => File.ReadAllText(Path.Combine(apiDirectory, file)).Contains(Prefix + "Infrastructure", StringComparison.Ordinal));

        Assert.Equal(["Program.cs"], files);
    }

    private static Task<EvaluatedProject> LoadAsync(string layer) => EvaluatedProject.LoadAsync(
        Path.Combine(SourceRoot, Prefix + layer, $"{Prefix}{layer}.csproj"),
        TestContext.Current.CancellationToken);

    private static IEnumerable<string> ExternalReferences(EvaluatedProject project) =>
        ExternalItemTypes
            .SelectMany(project.GetItems)
            .Where(reference => reference != BaseFramework);

    private static string FindSourceRoot([CallerFilePath] string thisFile = "") =>
        Path.GetFullPath(Path.Combine(Path.GetDirectoryName(thisFile)!, "..", "..", "src"));
}
