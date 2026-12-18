using HelpDesk.Application.Common;
using HelpDesk.Application.Dtos;
using HelpDesk.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace HelpDesk.Api.Controllers;

[ApiController]
[Route("api/users")]
[Authorize(Roles = Roles.Admin)]
public class UsersController : ControllerBase
{
    private readonly IUserService _users;

    public UsersController(IUserService users) => _users = users;

    [HttpGet]
    public async Task<ActionResult<PagedResult<UserDto>>> List([FromQuery] UserQuery query, CancellationToken ct) =>
        Ok(await _users.ListAsync(query, ct));

    [HttpGet("assignees")]
    public async Task<ActionResult<IReadOnlyList<UserLookupDto>>> Assignees(CancellationToken ct) =>
        Ok(await _users.ListAssigneesAsync(ct));

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<UserDto>> Get(Guid id, CancellationToken ct) =>
        Ok(await _users.GetAsync(id, ct));

    [HttpPost]
    public async Task<ActionResult<UserDto>> Create(CreateUserDto dto, CancellationToken ct)
    {
        var created = await _users.CreateAsync(dto, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<UserDto>> Update(Guid id, UpdateUserDto dto, CancellationToken ct) =>
        Ok(await _users.UpdateAsync(id, dto, ct));

    [HttpPatch("{id:guid}/deactivate")]
    public async Task<ActionResult<UserDto>> Deactivate(Guid id, CancellationToken ct) =>
        Ok(await _users.DeactivateAsync(id, ct));

    [HttpPatch("{id:guid}/unlock")]
    public async Task<ActionResult<UserDto>> Unlock(Guid id, CancellationToken ct) =>
        Ok(await _users.UnlockAsync(id, ct));

    [HttpPatch("{id:guid}/availability")]
    public async Task<ActionResult<UserDto>> Availability(Guid id, SetAvailabilityDto dto, CancellationToken ct) =>
        Ok(await _users.SetAvailabilityAsync(id, dto.IsAvailable, ct));

    [HttpPut("{id:guid}/subcategories")]
    public async Task<ActionResult<UserDto>> SubCategories(Guid id, SetUserSubCategoriesDto dto, CancellationToken ct) =>
        Ok(await _users.SetSubCategoriesAsync(id, dto.SubCategoryIds, ct));
}
