
using HelpDesk.Domain.Common;
using HelpDesk.Domain.Enums;

namespace HelpDesk.Domain.Entities;

public class StatusHistory : BaseEntity
{
    public Guid HelpDeskRequestId { get; private set; }

    public RequestStatus PreviousStatus { get; private set; }

    public RequestStatus NewStatus { get; private set; }

    public Guid ChangedById { get; private set; }

    public string? Reason { get; private set; }

    private StatusHistory()
    {
    }

    public StatusHistory(
        Guid helpDeskRequestId,
        RequestStatus previousStatus,
        RequestStatus newStatus,
        Guid changedById,
        string? reason = null)
    {
        HelpDeskRequestId = helpDeskRequestId;
        PreviousStatus = previousStatus;
        NewStatus = newStatus;
        ChangedById = changedById;
        Reason = reason;
    }
}
