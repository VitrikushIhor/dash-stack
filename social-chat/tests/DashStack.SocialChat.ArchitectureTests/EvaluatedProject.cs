using System.Diagnostics;
using System.Text.Json;

namespace DashStack.SocialChat.ArchitectureTests;

/// <summary>
/// A project as MSBuild sees it, with imported files, lists and conditions resolved. Evaluation needs neither a
/// restore nor a build, so it also works for a forbidden reference that makes a cycle, and it is never out of date
/// like <c>project.assets.json</c>.
/// </summary>
internal sealed class EvaluatedProject
{
    private readonly JsonElement _evaluation;

    private EvaluatedProject(JsonElement evaluation) => _evaluation = evaluation;

    public bool UsesWebSdk =>
        _evaluation.GetProperty("Properties").GetProperty("UsingMicrosoftNETSdkWeb").GetString() == "true";

    public static async Task<EvaluatedProject> LoadAsync(string projectFile, CancellationToken cancellationToken)
    {
        var start = new ProcessStartInfo("dotnet")
        {
            ArgumentList =
            {
                "msbuild",
                projectFile,
                "-getItem:ProjectReference,PackageReference,GlobalPackageReference,FrameworkReference,Reference",
                "-getProperty:UsingMicrosoftNETSdkWeb",
            },
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };

        using var process = Process.Start(start)!;
        var error = process.StandardError.ReadToEndAsync(cancellationToken);
        var output = await process.StandardOutput.ReadToEndAsync(cancellationToken);
        await process.WaitForExitAsync(cancellationToken);
        Assert.True(process.ExitCode == 0, output + await error);

        return new EvaluatedProject(JsonDocument.Parse(output).RootElement);
    }

    public IEnumerable<string> GetItems(string itemType) => _evaluation
        .GetProperty("Items")
        .GetProperty(itemType)
        .EnumerateArray()
        .Select(item => item.GetProperty("Identity").GetString()!);
}
