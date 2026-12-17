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

    public bool IsConfidential { get; private set; }

    // Employment Letter details
    public string? LetterType { get; private set; }

    public string? LetterPurpose { get; private set; }

    public string? LetterAddressee { get; private set; }

    // Employee Record Update details
    public string? ChangedField { get; private set; }

    public string? OldValue { get; private set; }

    public string? NewValue { get; private set; }

    // Leave and Attendance Correction details
    public DateOnly? CorrectionDate { get; private set; }

    public string? InternalSystemReference { get; private set; }

    private HelpDeskRequest()
    {
    }

    public HelpDeskRequest(
        string referenceNumber,
        string title,
        string description,
        Guid requesterId,
        Guid subCategoryId,
        Priority priority,
        bool isConfidential = false,
        bool requiresApproval = false,
        string? letterType = null,
        string? letterPurpose = null,
        string? letterAddressee = null,
        string? changedField = null,
        string? oldValue = null,
        string? newValue = null,
        DateOnly? correctionDate = null,
        string? internalSystemReference = null)
    {
        ReferenceNumber = referenceNumber;
        Title = title;
        Description = description;
        RequesterId = requesterId;
        SubCategoryId = subCategoryId;
        Priority = priority;
        IsConfidential = isConfidential;

        LetterType = letterType;
        LetterPurpose = letterPurpose;
        LetterAddressee = letterAddressee;

        ChangedField = changedField;
        OldValue = oldValue;
        NewValue = newValue;

        CorrectionDate = correctionDate;
        InternalSystemReference = internalSystemReference;

        Status = requiresApproval
            ? RequestStatus.WaitingForApproval
            : RequestStatus.New;
    }

    public void AssignTo(Guid assigneeId)
    {
        AssigneeId = assigneeId;
        UpdateTimestamp();
    }

    public void SetDueDate(DateTimeOffset dueAtUtc)
    {
        DueAtUtc = dueAtUtc;
        UpdateTimestamp();
    }
}