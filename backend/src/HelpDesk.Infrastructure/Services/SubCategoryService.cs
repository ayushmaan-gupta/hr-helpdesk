using HelpDesk.Application.Common;
using HelpDesk.Application.Dtos;
using HelpDesk.Application.Interfaces;
using HelpDesk.Domain.Entities;
using HelpDesk.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace HelpDesk.Infrastructure.Services;

public sealed class SubCategoryService : ISubCategoryService
{
    private const int MinActive = 5;
    private readonly HelpDeskDbContext _db;

    public SubCategoryService(HelpDeskDbContext db) => _db = db;

    public async Task<IReadOnlyList<SubCategoryDto>> ListActiveAsync(CancellationToken ct) =>
        await Query().Where(s => s.IsActive).OrderBy(s => s.Name).Select(Map).ToListAsync(ct);

    public async Task<IReadOnlyList<SubCategoryDto>> ListAllAsync(CancellationToken ct) =>
        await Query().OrderByDescending(s => s.IsActive).ThenBy(s => s.Name).Select(Map).ToListAsync(ct);

    public async Task<SubCategoryDto> GetAsync(Guid id, CancellationToken ct) =>
        await Query().Where(s => s.Id == id).Select(Map).FirstOrDefaultAsync(ct)
        ?? throw new NotFoundException("Sub-category not found.");

    public async Task<SubCategoryDto> CreateAsync(SaveSubCategoryDto dto, CancellationToken ct)
    {
        var category = await _db.Categories.Where(c => c.IsActive).OrderBy(c => c.CreatedAtUtc).FirstOrDefaultAsync(ct)
            ?? throw new ConflictException("No active category exists.");

        await EnsureUniqueNameAsync(category.Id, dto.Name, null, ct);

        var entity = new SubCategory(category.Id, dto.Name.Trim(), dto.Description.Trim(), dto.DefaultPriority,
            dto.SlaWorkingDays, dto.RequiresApproval, dto.IsConfidential, dto.RequiresAttachment, dto.FormType);
        _db.SubCategories.Add(entity);
        await _db.SaveChangesAsync(ct);
        return await GetAsync(entity.Id, ct);
    }

    public async Task<SubCategoryDto> UpdateAsync(Guid id, SaveSubCategoryDto dto, CancellationToken ct)
    {
        var entity = await _db.SubCategories.FirstOrDefaultAsync(s => s.Id == id, ct)
            ?? throw new NotFoundException("Sub-category not found.");

        await EnsureUniqueNameAsync(entity.CategoryId, dto.Name, id, ct);

        entity.Update(dto.Name.Trim(), dto.Description.Trim(), dto.DefaultPriority, dto.SlaWorkingDays,
            dto.RequiresApproval, dto.IsConfidential, dto.RequiresAttachment, dto.FormType);
        await _db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    public async Task<SubCategoryDto> SetActiveAsync(Guid id, bool active, CancellationToken ct)
    {
        var entity = await _db.SubCategories.FirstOrDefaultAsync(s => s.Id == id, ct)
            ?? throw new NotFoundException("Sub-category not found.");

        if (!active)
        {
            var activeCount = await _db.SubCategories.CountAsync(s => s.IsActive, ct);
            if (entity.IsActive && activeCount <= MinActive)
                throw new ConflictException($"At least {MinActive} sub-categories must stay active.");
            entity.Deactivate();
        }
        else
        {
            entity.Activate();
        }

        await _db.SaveChangesAsync(ct);
        return await GetAsync(id, ct);
    }

    private IQueryable<SubCategory> Query() => _db.SubCategories.Include(s => s.Category).AsNoTracking();

    private async Task EnsureUniqueNameAsync(Guid categoryId, string name, Guid? selfId, CancellationToken ct)
    {
        var n = name.Trim().ToLower();
        var exists = await _db.SubCategories.AnyAsync(
            s => s.CategoryId == categoryId && s.Name.ToLower() == n && (selfId == null || s.Id != selfId), ct);
        if (exists) throw new RequestValidationException("name", "A sub-category with this name already exists.");
    }

    private static readonly System.Linq.Expressions.Expression<Func<SubCategory, SubCategoryDto>> Map = s =>
        new SubCategoryDto(s.Id, s.CategoryId, s.Category.Name, s.Name, s.Description, s.DefaultPriority,
            s.RequiresApproval, s.IsConfidential, s.RequiresAttachment, s.SlaWorkingDays, s.FormType, s.IsActive);
}
