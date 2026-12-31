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
    public async Task Negotiation_checks_the_origin_too()
    {
        await using var api = new SocialChatApi(coreApi);

        using var response = await SendAsync(api, HttpMethod.Post, "/hubs/chat/negotiate", coreApi.Key.Sign(new()));

        await AssertErrorAsync(response, HttpStatusCode.Forbidden, "NOT_ALLOWED");
    }

    [Fact]
    public async Task Health_is_open()
    {
        await using var api = new SocialChatApi(coreApi);

        using var response = await SendAsync(api, HttpMethod.Get, "/health/live");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    private static async Task<HttpResponseMessage> SendAsync(SocialChatApi api, HttpMethod method, string path, string? token = null)
    {
        using var client = api.CreateClient();
        using var request = new HttpRequestMessage(method, path);
        request.Headers.Authorization = token is null ? null : new("Bearer", token);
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
