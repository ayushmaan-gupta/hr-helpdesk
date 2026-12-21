using HelpDesk.Domain.Enums;

namespace HelpDesk.Application.Dtos;

/// <summary>Bound from multipart/form-data so supporting files can travel with the request.</summary>
public sealed class CreateRequestDto
{
    public Guid SubCategoryId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public Priority? Priority { get; set; }
    public Dictionary<string, string>? Details { get; set; }
}

public sealed class RequestQuery
{
    public RequestStatus? Status { get; set; }
    public Guid? SubCategoryId { get; set; }
    public Priority? Priority { get; set; }
    public DateTimeOffset? From { get; set; }
    public DateTimeOffset? To { get; set; }
    public string? Search { get; set; }
    public Guid? AssigneeId { get; set; }
    public bool? Unassigned { get; set; }
    public bool? Overdue { get; set; }
    public bool? WaitingApproval { get; set; }
    public bool? Unresolved { get; set; }
    public bool? HighPriority { get; set; }
    public string? SortBy { get; set; }
    public string? SortDir { get; set; }
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 10;
}

public sealed record RequestListItemDto(
    Guid Id,
    string ReferenceNumber,
    string Title,
    Guid SubCategoryId,
    string SubCategoryName,
    RequestStatus Status,
    Priority Priority,
    Guid RequesterId,
    string RequesterName,
    Guid? AssigneeId,
    string? AssigneeName,
    bool IsConfidential,
    DateTimeOffset? DueAtUtc,
    bool IsOverdue,
    int? WorkingDaysLeft,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset? UpdatedAtUtc,
    ApprovalStatus? ApprovalStatus);

public sealed record CommentDto(
    Guid Id,
    Guid AuthorId,
    string AuthorName,
    string AuthorRole,
    string Content,
    bool IsInternal,
    DateTimeOffset CreatedAtUtc);

public sealed record AttachmentDto(
    Guid Id,
    string FileName,
    string ContentType,
    long SizeBytes,
    bool IsOutput,
    Guid UploadedById,
    string UploadedByName,
    DateTimeOffset CreatedAtUtc);

public sealed record StatusHistoryDto(
    Guid Id,
    RequestStatus PreviousStatus,
    RequestStatus NewStatus,
    Guid ChangedById,
    string ChangedByName,
    string? Reason,
    DateTimeOffset CreatedAtUtc);

public sealed record PriorityHistoryDto(
    Guid Id,
    Priority PreviousPriority,
    Priority NewPriority,
    Guid ChangedById,
    string ChangedByName,
    string Reason,
    DateTimeOffset CreatedAtUtc);

public sealed record AssignmentHistoryDto(
    Guid Id,
    string? PreviousAssigneeName,
    string NewAssigneeName,
    string AssignedByName,
    string? Reason,
    bool IsAutomatic,
    DateTimeOffset CreatedAtUtc);

public sealed record ApprovalDto(
    ApprovalStatus Status,
    string RequestedByName,
    string? ReviewedByName,
    string? DecisionComment,
    DateTimeOffset? ReviewedAtUtc);

/// <summary>What the signed-in user can do on this request. The server enforces every action again.</summary>
public sealed record RequestPermissionsDto(
    IReadOnlyList<RequestStatus> NextStatuses,
    bool CanReopen,
    bool CanChangePriority,
    bool CanAssign,
    bool CanComment,
    bool CanAddInternalNote,
    bool CanUploadSupporting,
    bool CanUploadOutput,
    bool CanDecideApproval,
    bool CanGenerateAiDraft);

public sealed record RequestDetailDto(
    RequestListItemDto Summary,
    string Description,
    FormType FormType,
    bool RequiresApproval,
    bool RequiresAttachment,
    IReadOnlyDictionary<string, string> Details,
    DateTimeOffset? ResolvedAtUtc,
    ApprovalDto? Approval,
    RequestPermissionsDto Permissions,
    IReadOnlyList<CommentDto> Comments,
    IReadOnlyList<AttachmentDto> Attachments,
    IReadOnlyList<StatusHistoryDto> StatusHistory,
    IReadOnlyList<PriorityHistoryDto> PriorityHistory,
    IReadOnlyList<AssignmentHistoryDto> AssignmentHistory);

public sealed record ChangeStatusDto(RequestStatus Status, string? Reason);
public sealed record ReopenDto(string Reason);
public sealed record ChangePriorityDto(Priority Priority, string Reason);
public sealed record AssignDto(Guid AssigneeId, string? Reason, bool Force = false);
public sealed record DecisionDto(bool Approve, string? Reason);
public sealed record AddCommentDto(string Content, bool IsInternal);
public sealed record AiDraftDto(string Text, string Source, string? Message);
