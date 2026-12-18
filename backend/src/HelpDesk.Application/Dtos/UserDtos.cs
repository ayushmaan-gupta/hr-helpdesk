namespace HelpDesk.Application.Dtos;

public sealed record UserDto(
    Guid Id,
    string FullName,
    string Email,
    string Role,
    string? Department,
    bool IsActive,
    bool IsAvailable,
    bool IsLockedOut,
    Guid? ReportingManagerId,
    string? ReportingManagerName,
    IReadOnlyList<Guid> SubCategoryIds,
    DateTimeOffset CreatedAtUtc);

public sealed record CreateUserDto(
    string FullName,
    string Email,
    string Password,
    string Role,
    string? Department,
    Guid? ReportingManagerId,
    bool IsAvailable = true);

public sealed record UpdateUserDto(
    string FullName,
    string Role,
    string? Department,
    Guid? ReportingManagerId,
    bool IsActive,
    bool IsAvailable,
    string? NewPassword);

public sealed record SetAvailabilityDto(bool IsAvailable);

public sealed record SetUserSubCategoriesDto(IReadOnlyList<Guid> SubCategoryIds);

public sealed class UserQuery
{
    public string? Search { get; set; }
    public string? Role { get; set; }
    public bool? IsActive { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 20;
}

public sealed record UserLookupDto(Guid Id, string FullName, string Role);
