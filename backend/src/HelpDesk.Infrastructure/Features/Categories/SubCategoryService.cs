using HelpDesk.Application.Features.Categories.DTOs;
using HelpDesk.Application.Features.Categories.Interfaces;
using HelpDesk.Domain.Entities;
using HelpDesk.Domain.Enums;
using HelpDesk.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace HelpDesk.Infrastructure.Features.Categories;

public class SubCategoryService : ISubCategoryService
{
    private readonly HelpDeskDbContext _dbContext;

    public SubCategoryService(HelpDeskDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<List<SubCategoryResponse>> GetActiveAsync(
        CancellationToken cancellationToken = default)
    {
        return await _dbContext.SubCategories
            .AsNoTracking()
            .Where(x => x.IsActive)
            .OrderBy(x => x.Name)
            .Select(x => Map(x))
            .ToListAsync(cancellationToken);
    }

    public async Task<SubCategoryResponse?> GetByIdAsync(
        Guid id,
        CancellationToken cancellationToken = default)
    {
        var entity = await _dbContext.SubCategories
            .AsNoTracking()
            .FirstOrDefaultAsync(
                x => x.Id == id && x.IsActive,
                cancellationToken);

        return entity is null ? null : Map(entity);
    }

    public async Task<SubCategoryResponse> CreateAsync(
        CreateSubCategoryRequest request,
        CancellationToken cancellationToken = default)
    {
        var categoryExists = await _dbContext.Categories
            .AnyAsync(
                x => x.Id == request.CategoryId && x.IsActive,
                cancellationToken);

        if (!categoryExists)
            throw new KeyNotFoundException("Active category not found.");

        var duplicate = await _dbContext.SubCategories
            .AnyAsync(
                x => x.CategoryId == request.CategoryId &&
                     x.Name.ToLower() == request.Name.Trim().ToLower(),
                cancellationToken);

        if (duplicate)
            throw new InvalidOperationException(
                "A sub-category with this name already exists.");

        if (request.IsConfidential &&
            request.DefaultPriority > Priority.High)
        {
            throw new InvalidOperationException(
                "Confidential sub-categories must have High or Critical priority.");
        }

        var entity = new SubCategory(
            request.CategoryId,
            request.Name.Trim(),
            request.Description.Trim(),
            request.DefaultPriority,
            request.SlaWorkingDays,
            request.RequiresApproval,
            request.IsConfidential,
            request.RequiresAttachment);

        _dbContext.SubCategories.Add(entity);
        await _dbContext.SaveChangesAsync(cancellationToken);

        return Map(entity);
    }

    public async Task<bool> UpdateAsync(
        Guid id,
        UpdateSubCategoryRequest request,
        CancellationToken cancellationToken = default)
    {
        var entity = await _dbContext.SubCategories
            .FirstOrDefaultAsync(
                x => x.Id == id && x.IsActive,
                cancellationToken);

        if (entity is null)
            return false;

        if (request.IsConfidential &&
            request.DefaultPriority > Priority.High)
        {
            throw new InvalidOperationException(
                "Confidential sub-categories must have High or Critical priority.");
        }

        var duplicate = await _dbContext.SubCategories
            .AnyAsync(
                x => x.CategoryId == entity.CategoryId &&
                     x.Id != id &&
                     x.Name.ToLower() == request.Name.Trim().ToLower(),
                cancellationToken);

        if (duplicate)
            throw new InvalidOperationException(
                "A sub-category with this name already exists.");

        entity.UpdateDetails(
            request.Name.Trim(),
            request.Description.Trim(),
            request.DefaultPriority,
            request.SlaWorkingDays,
            request.RequiresApproval,
            request.IsConfidential,
            request.RequiresAttachment);

        await _dbContext.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task<bool> DeactivateAsync(
        Guid id,
        CancellationToken cancellationToken = default)
    {
        var entity = await _dbContext.SubCategories
            .FirstOrDefaultAsync(
                x => x.Id == id && x.IsActive,
                cancellationToken);

        if (entity is null)
            return false;

        entity.Deactivate();
        await _dbContext.SaveChangesAsync(cancellationToken);

        return true;
    }

    private static SubCategoryResponse Map(SubCategory entity)
    {
        return new SubCategoryResponse
        {
            Id = entity.Id,
            CategoryId = entity.CategoryId,
            Name = entity.Name,
            Description = entity.Description,
            DefaultPriority = entity.DefaultPriority,
            RequiresApproval = entity.RequiresApproval,
            IsConfidential = entity.IsConfidential,
            RequiresAttachment = entity.RequiresAttachment,
            SlaWorkingDays = entity.SlaWorkingDays,
            IsActive = entity.IsActive
        };
    }
}