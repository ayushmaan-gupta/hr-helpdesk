using HelpDesk.Application.Common;
using HelpDesk.Application.Dtos;

namespace HelpDesk.Application.Interfaces;

public interface IAuthService
{
    Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken ct);
    Task RequestPasswordResetAsync(PasswordResetRequest request, CancellationToken ct);
    Task<bool> CompletePasswordResetAsync(CompletePasswordResetRequest request, CancellationToken ct);
    Task<UserProfileDto> GetProfileAsync(CancellationToken ct);
}

public interface IUserService
{
    Task<PagedResult<UserDto>> ListAsync(UserQuery query, CancellationToken ct);
    Task<UserDto> GetAsync(Guid id, CancellationToken ct);
    Task<UserDto> CreateAsync(CreateUserDto dto, CancellationToken ct);
    Task<UserDto> UpdateAsync(Guid id, UpdateUserDto dto, CancellationToken ct);
    Task<UserDto> DeactivateAsync(Guid id, CancellationToken ct);
    Task<UserDto> UnlockAsync(Guid id, CancellationToken ct);
    Task<UserDto> SetAvailabilityAsync(Guid id, bool isAvailable, CancellationToken ct);
    Task<UserDto> SetSubCategoriesAsync(Guid id, IReadOnlyList<Guid> subCategoryIds, CancellationToken ct);
    Task<IReadOnlyList<UserLookupDto>> ListAssigneesAsync(CancellationToken ct);
}

public interface ISubCategoryService
{
    Task<IReadOnlyList<SubCategoryDto>> ListActiveAsync(CancellationToken ct);
    Task<IReadOnlyList<SubCategoryDto>> ListAllAsync(CancellationToken ct);
    Task<SubCategoryDto> GetAsync(Guid id, CancellationToken ct);
    Task<SubCategoryDto> CreateAsync(SaveSubCategoryDto dto, CancellationToken ct);
    Task<SubCategoryDto> UpdateAsync(Guid id, SaveSubCategoryDto dto, CancellationToken ct);
    Task<SubCategoryDto> SetActiveAsync(Guid id, bool active, CancellationToken ct);
}

/// <summary>A file received by the API, wrapped so the Application layer does not depend on ASP.NET types.</summary>
public sealed record FileUpload(string FileName, string ContentType, long Length, Func<Stream> OpenReadStream);

public sealed record FileDownload(Stream Content, string ContentType, string FileName);

public interface IRequestService
{
    Task<RequestDetailDto> CreateAsync(CreateRequestDto dto, IReadOnlyList<FileUpload> files, CancellationToken ct);
    Task<PagedResult<RequestListItemDto>> ListAsync(string scope, RequestQuery query, CancellationToken ct);
    Task<RequestDetailDto> GetAsync(Guid id, CancellationToken ct);
    Task<RequestDetailDto> ChangeStatusAsync(Guid id, ChangeStatusDto dto, CancellationToken ct);
    Task<RequestDetailDto> ReopenAsync(Guid id, ReopenDto dto, CancellationToken ct);
    Task<RequestDetailDto> ChangePriorityAsync(Guid id, ChangePriorityDto dto, CancellationToken ct);
    Task<RequestDetailDto> AssignAsync(Guid id, AssignDto dto, CancellationToken ct);
    Task<RequestDetailDto> DecideApprovalAsync(Guid id, DecisionDto dto, CancellationToken ct);
    Task<CommentDto> AddCommentAsync(Guid id, AddCommentDto dto, CancellationToken ct);
    Task<AttachmentDto> UploadAttachmentAsync(Guid id, FileUpload file, bool isOutput, CancellationToken ct);
    Task<FileDownload> DownloadAttachmentAsync(Guid id, Guid attachmentId, CancellationToken ct);
    Task<AiDraftDto> GenerateLetterDraftAsync(Guid id, CancellationToken ct);
}

public interface IDashboardService
{
    Task<AdminDashboardDto> GetAdminAsync(CancellationToken ct);
    Task<MyDashboardDto> GetMineAsync(CancellationToken ct);
    Task<IReadOnlyList<ActivityItemDto>> GetActivityAsync(int take, CancellationToken ct);
}

public enum NotificationEvent
{
    Created,
    Assigned,
    StatusChanged,
    Resolved,
    Reopened,
    ApprovalRequested,
    ApprovalDecided,
    NoAssigneeAvailable
}

public sealed record NotificationMessage(
    NotificationEvent Event,
    Guid RequestId,
    string ReferenceNumber,
    string Status,
    bool IsConfidential,
    string? Title,
    IReadOnlyList<string> ToEmails,
    string? Note = null);

/// <summary>Sending never throws: failures are logged and written to the email log.</summary>
public interface INotificationService
{
    Task SendAsync(NotificationMessage message, CancellationToken ct);
}

public sealed record AiLetterInput(string EmployeeName, string LetterType, string Purpose, string AddressedTo);

public interface IAiAssistantService
{
    /// <summary>Always returns a draft: AI text when possible, otherwise the template fallback.</summary>
    Task<AiDraftDto> GenerateLetterDraftAsync(AiLetterInput input, bool isConfidential, CancellationToken ct);
}

public interface ITokenService
{
    (string Token, DateTimeOffset ExpiresAtUtc) Create(UserProfileDto user);
}

public interface ITestSupportService
{
    /// <summary>Deletes all requests and restores the seeded users. Only reachable in test environments.</summary>
    Task ResetAsync(CancellationToken ct);
}
