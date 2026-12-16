
using HelpDesk.Domain.Common;
using HelpDesk.Domain.Enums;

namespace HelpDesk.Domain.Entities;

public class RequestApproval : BaseEntity
{
    public Guid HelpDeskRequestId { get; private set; }

    public Guid RequestedById { get; private set; }

    public Guid? ReviewedById { get; private set; }

    public ApprovalStatus Status { get; private set; }
        = ApprovalStatus.Pending;

    public string? DecisionComment { get; private set; }

    public DateTimeOffset? ReviewedAtUtc { get; private set; }

    private RequestApproval()
    {
    }

    public RequestApproval(Guid helpDeskRequestId, Guid requestedById)
    {
        HelpDeskRequestId = helpDeskRequestId;
        RequestedById = requestedById;
    }

    public void Approve(Guid reviewerId, string? comment = null)
    {
        Status = ApprovalStatus.Approved;
        ReviewedById = reviewerId;
        DecisionComment = comment;
        ReviewedAtUtc = DateTimeOffset.UtcNow;
        UpdateTimestamp();
    }

    public void Reject(Guid reviewerId, string comment)
    {
        Status = ApprovalStatus.Rejected;
        ReviewedById = reviewerId;
        DecisionComment = comment;
        ReviewedAtUtc = DateTimeOffset.UtcNow;
        UpdateTimestamp();
    }
}
