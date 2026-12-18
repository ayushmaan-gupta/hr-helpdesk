using HelpDesk.Application.Common;
using HelpDesk.Application.Dtos;
using HelpDesk.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace HelpDesk.Api.Controllers;

[ApiController]
[Route("api/dashboard")]
[Authorize]
public class DashboardController : ControllerBase
{
    private readonly IDashboardService _dashboard;

    public DashboardController(IDashboardService dashboard) => _dashboard = dashboard;

    [HttpGet("admin")]
    [Authorize(Roles = Roles.Admin)]
    public async Task<ActionResult<AdminDashboardDto>> Admin(CancellationToken ct) =>
        Ok(await _dashboard.GetAdminAsync(ct));

    [HttpGet("me")]
    public async Task<ActionResult<MyDashboardDto>> Mine(CancellationToken ct) =>
        Ok(await _dashboard.GetMineAsync(ct));

    [HttpGet("activity")]
    [Authorize(Roles = Roles.Admin)]
    public async Task<ActionResult<IReadOnlyList<ActivityItemDto>>> Activity([FromQuery] int take = 40, CancellationToken ct = default) =>
        Ok(await _dashboard.GetActivityAsync(take, ct));
}
