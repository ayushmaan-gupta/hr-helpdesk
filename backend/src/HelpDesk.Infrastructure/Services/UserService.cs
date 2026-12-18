using HelpDesk.Application.Common;
using HelpDesk.Application.Dtos;
using HelpDesk.Application.Interfaces;
using HelpDesk.Domain.Entities;
using HelpDesk.Infrastructure.Identity;
using HelpDesk.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace HelpDesk.Infrastructure.Services;

public sealed class UserService : IUserService
{
    private readonly HelpDeskDbContext _db;
    private readonly UserManager<ApplicationUser> _users;
    private readonly ICurrentUser _me;

    public UserService(HelpDeskDbContext db, UserManager<ApplicationUser> users, ICurrentUser me)
    {
        _db = db;
        _users = users;
        _me = me;
    }

    public async Task<PagedResult<UserDto>> ListAsync(UserQuery query, CancellationToken ct)
    {
        var page = Math.Max(1, query.Page);
        var size = Math.Clamp(query.PageSize, 1, 100);

        var q =
            from u in _db.Users
            join ur in _db.UserRoles on u.Id equals ur.UserId into urs
            from ur in urs.DefaultIfEmpty()
            join r in _db.Roles on ur.RoleId equals r.Id into rs
            from r in rs.DefaultIfEmpty()
            select new { User = u, Role = r.Name };

        if (!string.IsNullOrWhiteSpace(query.Role)) q = q.Where(x => x.Role == query.Role);
        if (query.IsActive.HasValue) q = q.Where(x => x.User.IsActive == query.IsActive.Value);
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = "%" + query.Search.Trim() + "%";
            q = q.Where(x => EF.Functions.ILike(x.User.FullName, term) || EF.Functions.ILike(x.User.Email!, term));
        }

        var total = await q.CountAsync(ct);
        var rows = await q.OrderBy(x => x.User.FullName).Skip((page - 1) * size).Take(size).ToListAsync(ct);

        var items = await MapAsync(rows.Select(r => (r.User, r.Role ?? string.Empty)).ToList(), ct);
        return new PagedResult<UserDto>(items, total, page, size);
    }

    public async Task<UserDto> GetAsync(Guid id, CancellationToken ct)
    {
        var user = await _users.FindByIdAsync(id.ToString()) ?? throw new NotFoundException("User not found.");
        return (await MapAsync(new List<(ApplicationUser, string)> { (user, await RoleOf(user)) }, ct))[0];
    }

    public async Task<UserDto> CreateAsync(CreateUserDto dto, CancellationToken ct)
    {
        var email = dto.Email.Trim();
        if (await _users.FindByEmailAsync(email) is not null)
            throw new RequestValidationException("email", "A user with this email already exists.");

        await EnsureManagerAsync(dto.ReportingManagerId, null);

        var user = new ApplicationUser
        {
            Id = Guid.NewGuid(),
            UserName = email,
            Email = email,
            EmailConfirmed = true,
            FullName = dto.FullName.Trim(),
            Department = dto.Department?.Trim(),
            ReportingManagerId = dto.ReportingManagerId,
            IsAvailable = dto.IsAvailable,
            IsActive = true,
            LockoutEnabled = true
        };

        var result = await _users.CreateAsync(user, dto.Password);
        if (!result.Succeeded) throw FromIdentity(result, "password");

        await _users.AddToRoleAsync(user, dto.Role);
        return await GetAsync(user.Id, ct);
    }

    public async Task<UserDto> UpdateAsync(Guid id, UpdateUserDto dto, CancellationToken ct)
    {
        var user = await _users.FindByIdAsync(id.ToString()) ?? throw new NotFoundException("User not found.");

        if (id == _me.UserId && (!dto.IsActive || dto.Role != Roles.Admin))
            throw new ConflictException("You cannot deactivate yourself or remove your own Admin role.");

        await EnsureManagerAsync(dto.ReportingManagerId, id);

        user.FullName = dto.FullName.Trim();
        user.Department = dto.Department?.Trim();
        user.ReportingManagerId = dto.ReportingManagerId;
        user.IsActive = dto.IsActive;
        user.IsAvailable = dto.IsAvailable;

        var update = await _users.UpdateAsync(user);
        if (!update.Succeeded) throw FromIdentity(update, "fullName");

        var current = await _users.GetRolesAsync(user);
        if (current.Count != 1 || current[0] != dto.Role)
        {
            if (current.Count > 0) await _users.RemoveFromRolesAsync(user, current);
            await _users.AddToRoleAsync(user, dto.Role);
        }

        if (!string.IsNullOrEmpty(dto.NewPassword))
        {
            if (await _users.HasPasswordAsync(user)) await _users.RemovePasswordAsync(user);
            var pw = await _users.AddPasswordAsync(user, dto.NewPassword);
            if (!pw.Succeeded) throw FromIdentity(pw, "newPassword");
        }

        return await GetAsync(id, ct);
    }

    public async Task<UserDto> DeactivateAsync(Guid id, CancellationToken ct)
    {
        if (id == _me.UserId) throw new ConflictException("You cannot deactivate your own account.");
        var user = await _users.FindByIdAsync(id.ToString()) ?? throw new NotFoundException("User not found.");
        user.IsActive = false;
        await _users.UpdateAsync(user);
        return await GetAsync(id, ct);
    }

    public async Task<UserDto> UnlockAsync(Guid id, CancellationToken ct)
    {
        var user = await _users.FindByIdAsync(id.ToString()) ?? throw new NotFoundException("User not found.");
        await _users.SetLockoutEndDateAsync(user, null);
        await _users.ResetAccessFailedCountAsync(user);
        return await GetAsync(id, ct);
    }

    public async Task<UserDto> SetAvailabilityAsync(Guid id, bool isAvailable, CancellationToken ct)
    {
        var user = await _users.FindByIdAsync(id.ToString()) ?? throw new NotFoundException("User not found.");
        user.IsAvailable = isAvailable;
        await _users.UpdateAsync(user);
        return await GetAsync(id, ct);
    }

    public async Task<UserDto> SetSubCategoriesAsync(Guid id, IReadOnlyList<Guid> subCategoryIds, CancellationToken ct)
    {
        var user = await _users.FindByIdAsync(id.ToString()) ?? throw new NotFoundException("User not found.");
        if (await RoleOf(user) != Roles.Assignee)
            throw new ConflictException("Only users with the Assignee role can be mapped to sub-categories.");

        var wanted = subCategoryIds.Distinct().ToList();
        var valid = await _db.SubCategories.Where(s => wanted.Contains(s.Id)).Select(s => s.Id).ToListAsync(ct);
        if (valid.Count != wanted.Count)
            throw new RequestValidationException("subCategoryIds", "One or more sub-categories do not exist.");

        var existing = await _db.AssigneeSubCategories.Where(m => m.UserId == id).ToListAsync(ct);
        _db.AssigneeSubCategories.RemoveRange(existing.Where(m => !wanted.Contains(m.SubCategoryId)));
        foreach (var sc in wanted.Where(w => existing.All(m => m.SubCategoryId != w)))
            _db.AssigneeSubCategories.Add(new AssigneeSubCategory(id, sc));

        await _db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task<IReadOnlyList<UserLookupDto>> ListAssigneesAsync(CancellationToken ct)
    {
        var rows = await (
            from u in _db.Users
            join ur in _db.UserRoles on u.Id equals ur.UserId
            join r in _db.Roles on ur.RoleId equals r.Id
            where r.Name == Roles.Assignee && u.IsActive
            orderby u.FullName
            select new UserLookupDto(u.Id, u.FullName, r.Name!)).ToListAsync(ct);
        return rows;
    }

    // ---- helpers ----

    private async Task<string> RoleOf(ApplicationUser user) =>
        (await _users.GetRolesAsync(user)).FirstOrDefault() ?? string.Empty;

    private async Task EnsureManagerAsync(Guid? managerId, Guid? selfId)
    {
        if (managerId is null) return;
        if (managerId == selfId) throw new RequestValidationException("reportingManagerId", "A user cannot report to themselves.");
        if (await _users.FindByIdAsync(managerId.Value.ToString()) is null)
            throw new RequestValidationException("reportingManagerId", "The reporting manager does not exist.");
    }

    private static RequestValidationException FromIdentity(IdentityResult result, string field) =>
        new(field, string.Join(" ", result.Errors.Select(e => e.Description)));

    private async Task<IReadOnlyList<UserDto>> MapAsync(List<(ApplicationUser User, string Role)> rows, CancellationToken ct)
    {
        var ids = rows.Select(r => r.User.Id).ToList();
        var maps = await _db.AssigneeSubCategories.Where(m => ids.Contains(m.UserId)).ToListAsync(ct);
        var managerIds = rows.Where(r => r.User.ReportingManagerId.HasValue).Select(r => r.User.ReportingManagerId!.Value).Distinct().ToList();
        var managers = await _db.Users.Where(u => managerIds.Contains(u.Id)).ToDictionaryAsync(u => u.Id, u => u.FullName, ct);
        var now = DateTimeOffset.UtcNow;

        return rows.Select(r => new UserDto(
            r.User.Id,
            r.User.FullName,
            r.User.Email ?? string.Empty,
            r.Role,
            r.User.Department,
            r.User.IsActive,
            r.User.IsAvailable,
            r.User.LockoutEnd.HasValue && r.User.LockoutEnd.Value > now,
            r.User.ReportingManagerId,
            r.User.ReportingManagerId.HasValue && managers.TryGetValue(r.User.ReportingManagerId.Value, out var mn) ? mn : null,
            maps.Where(m => m.UserId == r.User.Id).Select(m => m.SubCategoryId).ToList(),
            r.User.CreatedAtUtc)).ToList();
    }
}
