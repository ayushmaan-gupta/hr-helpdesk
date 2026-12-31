using HelpDesk.Api.Controllers;
using HelpDesk.Api.Services;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;

namespace HelpDesk.Tests;

public class MessageEnhancementTests
{
    [Fact]
    public async Task Mock_rewrite_is_role_appropriate_and_cached_until_a_fresh_retry()
    {
        var config = new ConfigurationBuilder().Build();
        using var cache = new MemoryCache(new MemoryCacheOptions());
        var service = new MessageEnhancementService(
            Mock.Of<IHttpClientFactory>(),
            config,
            cache,
            NullLogger<MessageEnhancementService>.Instance);
        var context = new EnhanceTicketContext("HR-2026-0014", "Verification letter", "In progress", null);

        const string employeeDraft = "i want to know the status of my request HR-2026-0014";
        var employee = await service.EnhanceAsync(employeeDraft, "employee", "formal", context, false, CancellationToken.None);
        var cached = await service.EnhanceAsync(employeeDraft, "employee", "formal", context, false, CancellationToken.None);
        var fresh = await service.EnhanceAsync(employeeDraft, "employee", "formal", context, true, CancellationToken.None);
        var detailed = await service.EnhanceAsync(employeeDraft, "employee", "detailed", context, false, CancellationToken.None);
        var concise = await service.EnhanceAsync(employeeDraft, "employee", "concise", context, false, CancellationToken.None);
        var assignee = await service.EnhanceAsync("i will check this", "assignee", "formal", context, true, CancellationToken.None);
        var spelling = await service.EnhanceAsync(
            "i want to know the statues of my employement verification",
            "employee",
            "formal",
            context,
            true,
            CancellationToken.None);
        var misspelledInform = await service.EnhanceAsync(
            "please infom me about my request",
            "employee",
            "formal",
            context,
            true,
            CancellationToken.None);

        Assert.Equal("I would appreciate an update regarding the status of my request HR-2026-0014.\n\nThank you for your assistance.", employee.EnhancedText);
        Assert.Contains("I would like to know the status of my request HR-2026-0014.", detailed.EnhancedText);
        Assert.Contains("Please let me know if any additional information is needed.", detailed.EnhancedText);
        Assert.Equal("Please update me on the status of my request HR-2026-0014.", concise.EnhancedText);
        Assert.Contains("the status of my employment verification", spelling.EnhancedText);
        Assert.DoesNotContain("statues", spelling.EnhancedText);
        Assert.DoesNotContain("employement", spelling.EnhancedText);
        Assert.Contains("inform me about my request", misspelledInform.EnhancedText);
        Assert.DoesNotContain("infom", misspelledInform.EnhancedText);
        Assert.False(employee.Cached);
        Assert.True(cached.Cached);
        Assert.False(fresh.Cached);
        Assert.Contains("Could you please provide an update on the status of my request HR-2026-0014?", fresh.EnhancedText);
        Assert.NotEqual(employee.EnhancedText, detailed.EnhancedText);
        Assert.NotEqual(detailed.EnhancedText, concise.EnhancedText);
        Assert.Equal("I will check this.\n\nThank you for your time.", assignee.EnhancedText);
        Assert.False(assignee.Cached);
    }
}
