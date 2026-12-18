using HelpDesk.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace HelpDesk.Api.Controllers;

/// <summary>QA helper. Returns 404 unless Testing:EnableTestEndpoints is true (never in production).</summary>
[ApiController]
[Route("api/test")]
[AllowAnonymous]
public class TestController : ControllerBase
{
    private readonly ITestSupportService _support;
    private readonly IConfiguration _config;

    public TestController(ITestSupportService support, IConfiguration config)
    {
        _support = support;
        _config = config;
    }

    [HttpPost("reset")]
    public async Task<IActionResult> Reset(CancellationToken ct)
    {
        if (!string.Equals(_config["Testing:EnableTestEndpoints"], "true", StringComparison.OrdinalIgnoreCase))
            return NotFound();

        await _support.ResetAsync(ct);
        return Ok(new { status = "reset", message = "Requests cleared and seed data restored." });
    }
}
