using HelpDesk.Application.Features.Categories.DTOs;

namespace HelpDesk.Application.Features.Categories.Interfaces;

public interface ISubCategoryService
{
    Task<List<SubCategoryResponse>> GetActiveAsync(
        CancellationToken cancellationToken = default);

    Task<SubCategoryResponse?> GetByIdAsync(
        Guid id,
        CancellationToken cancellationToken = default);

    Task<SubCategoryResponse> CreateAsync(
        CreateSubCategoryRequest request,
        CancellationToken cancellationToken = default);

    Task<bool> UpdateAsync(
        Guid id,
        UpdateSubCategoryRequest request,
        CancellationToken cancellationToken = default);

    Task<bool> DeactivateAsync(
        Guid id,
        CancellationToken cancellationToken = default);
}