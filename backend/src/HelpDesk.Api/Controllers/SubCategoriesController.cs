using HelpDesk.Application.Common;
using HelpDesk.Application.Dtos;
using HelpDesk.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace HelpDesk.Api.Controllers;

[ApiController]
[Route("api/subcategories")]
[Authorize]
public class SubCategoriesController : ControllerBase
{
    private readonly ISubCategoryService _subs;

    public SubCategoriesController(ISubCategoryService subs) => _subs = subs;

    /// <summary>Active sub-categories for everyone. Admins can pass includeInactive=true.</summary>
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<SubCategoryDto>>> List([FromQuery] bool includeInactive, CancellationToken ct)
    {
        if (includeInactive && User.FindFirst("role")?.Value == Roles.Admin)
            return Ok(await _subs.ListAllAsync(ct));
        return Ok(await _subs.ListActiveAsync(ct));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<SubCategoryDto>> Get(Guid id, CancellationToken ct) =>
        Ok(await _subs.GetAsync(id, ct));

    [HttpPost]
    [Authorize(Roles = Roles.Admin)]
    public async Task<ActionResult<SubCategoryDto>> Create(SaveSubCategoryDto dto, CancellationToken ct)
    {
        var created = await _subs.CreateAsync(dto, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = Roles.Admin)]
    public async Task<ActionResult<SubCategoryDto>> Update(Guid id, SaveSubCategoryDto dto, CancellationToken ct) =>
        Ok(await _subs.UpdateAsync(id, dto, ct));

    [HttpPatch("{id:guid}/deactivate")]
    [Authorize(Roles = Roles.Admin)]
    public async Task<ActionResult<SubCategoryDto>> Deactivate(Guid id, CancellationToken ct) =>
        Ok(await _subs.SetActiveAsync(id, false, ct));

    [HttpPatch("{id:guid}/activate")]
    [Authorize(Roles = Roles.Admin)]
    public async Task<ActionResult<SubCategoryDto>> Activate(Guid id, CancellationToken ct) =>
        Ok(await _subs.SetActiveAsync(id, true, ct));
}
