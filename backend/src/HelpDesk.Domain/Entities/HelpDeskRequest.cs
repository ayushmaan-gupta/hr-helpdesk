using HelpDesk.Domain.Common;
using HelpDesk.Domain.Enums;

namespace HelpDesk.Domain.Entities;

public class HelpDeskRequest : BaseEntity
{
    public string ReferenceNumber { get; private set; } = string.Empty;
    public string Title { get; private set; } = string.Empty;
    public string Description { get; private set; } = string.Empty;
    public Guid RequesterId { get; private set; }
    public Guid? AssigneeId { get; private set; }
    public Guid SubCategoryId { get; private set; }
    public SubCategory SubCategory { get; private set; } = null!;
    public RequestStatus Status { get; private set; } = RequestStatus.New;
    public Priority Priority { get; private set; }
    public DateTimeOffset? DueAtUtc { get; private set; }
    public DateTimeOffset? ResolvedAtUtc { get; private set; }
    public bool IsConfidential { get; private set; }

    /// <summary>Sub-category specific fields (letter type, old/new value, dates...) as JSON.</summary>
    public string? DetailsJson { get; private set; }

    private HelpDeskRequest() { }

    public HelpDeskRequest(
        string referenceNumber,
        string title,
        string description,
        Guid requesterId,
        Guid subCategoryId,
        Priority priority,
        bool isConfidential = false,
        string? detailsJson = null)
    {
        ReferenceNumber = referenceNumber;
        Title = title;
        Description = description;
        RequesterId = requesterId;
        SubCategoryId = subCategoryId;
        Priority = priority;
        IsConfidential = isConfidential;
        DetailsJson = detailsJson;
    }

    public void AssignTo(Guid? assigneeId)
    {
        AssigneeId = assigneeId;
        UpdateTimestamp();
    }

    public void SetDueDate(DateTimeOffset dueAtUtc)
    {
        DueAtUtc = dueAtUtc;
        UpdateTimestamp();
    }

    /// <summary>Transition validity is decided by the Application layer's StatusTransitionPolicy.</summary>
    public void SetStatus(RequestStatus status)
    {
        Status = status;
        if (status == RequestStatus.Resolved) ResolvedAtUtc = DateTimeOffset.UtcNow;
        else if (status == RequestStatus.InProgress || status == RequestStatus.Reopened) ResolvedAtUtc = null;
        UpdateTimestamp();
    }

    public void SetPriority(Priority priority)
    {
        Priority = priority;
        UpdateTimestamp();
    }
}
