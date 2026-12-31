using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace DashStack.SocialChat.IntegrationTests;

public sealed class RestSignInTests(CoreApi coreApi) : IClassFixture<CoreApi>
{
    private const string UnknownPath = "/v1/nothing-here";

    [Fact]
    public async Task Token_in_the_header_signs_in()
    {
        await using var api = new SocialChatApi(coreApi);

        using var response = await SendAsync(api, HttpMethod.Get, UnknownPath, coreApi.Key.Sign(new()));

        await AssertErrorAsync(response, HttpStatusCode.NotFound, "NOT_FOUND");
    }

    [Fact]
    public async Task Any_path_without_a_token_needs_sign_in()
    {
        await using var api = new SocialChatApi(coreApi);

        using var response = await SendAsync(api, HttpMethod.Get, UnknownPath);

        await AssertErrorAsync(response, HttpStatusCode.Unauthorized, "UNAUTHENTICATED");
        Assert.Equal("Bearer", response.Headers.WwwAuthenticate.ToString());
    }

    [Fact]
    public async Task Token_in_the_address_does_not_sign_in()
    {
        await using var api = new SocialChatApi(coreApi);

        using var response = await SendAsync(api, HttpMethod.Get, $"{UnknownPath}?access_token={coreApi.Key.Sign(new())}");

        await AssertErrorAsync(response, HttpStatusCode.Unauthorized, "UNAUTHENTICATED");
    }

    [Fact]
    public async Task Rejected_token_gets_no_details()
    {
        await using var api = new SocialChatApi(coreApi);

        using var response = await SendAsync(api, HttpMethod.Get, UnknownPath, coreApi.Key.Sign(new() { Audience = "dash-stack-api" }));

        await AssertErrorAsync(response, HttpStatusCode.Unauthorized, "UNAUTHENTICATED");
        Assert.Equal("Bearer", response.Headers.WwwAuthenticate.ToString());
    }

    [Fact]
    public async Task Small_clock_difference_is_allowed()
    {
        await using var api = new SocialChatApi(coreApi);

        // Again with a new token, because on a busy machine the first one can be too old when it arrives.
        await Eventually.IsTrueAsync(async () =>
        {
            using var response = await SendAsync(api, HttpMethod.Get, UnknownPath, coreApi.Key.Sign(new() { Life = TimeSpan.FromSeconds(-3) }));
            return response.StatusCode == HttpStatusCode.NotFound;
        });
    }

    [Theory]
    [InlineData(null, HttpStatusCode.Forbidden, "NOT_ALLOWED")]
    [InlineData(SocialChatApi.AllowedOrigin, HttpStatusCode.NotFound, "NOT_FOUND")]
    public async Task Hub_has_no_negotiation(string? origin, HttpStatusCode status, string code)
    {
        await using var api = new SocialChatApi(coreApi);

        using var response = await SendAsync(api, HttpMethod.Post, "/hubs/chat/negotiate?negotiateVersion=1", coreApi.Key.Sign(new()), origin);

        await AssertErrorAsync(response, status, code);
    }

    [Fact]
    public async Task Health_is_open()
    {
        await using var api = new SocialChatApi(coreApi);

        using var response = await SendAsync(api, HttpMethod.Get, "/health/live");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private static async Task<HttpResponseMessage> SendAsync(
        SocialChatApi api,
        HttpMethod method,
        string path,
        string? token = null,
        string? origin = null)
    {
        using var client = api.CreateClient();
        using var request = new HttpRequestMessage(method, path);
        request.Headers.Authorization = token is null ? null : new("Bearer", token);
        if (origin is not null)
        {
            request.Headers.Add("Origin", origin);
        }

        return await client.SendAsync(request, TestContext.Current.CancellationToken);
    }

    private static async Task AssertErrorAsync(HttpResponseMessage response, HttpStatusCode status, string code)
    {
        Assert.Equal(status, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>(TestContext.Current.CancellationToken);
        Assert.Equal(code, problem.GetProperty("code").GetString());
    }
}
