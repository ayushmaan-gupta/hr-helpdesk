
using HelpDesk.Domain.Common;
using HelpDesk.Domain.Enums;

namespace HelpDesk.Domain.Entities;

public class PriorityHistory : BaseEntity
{
    public Guid HelpDeskRequestId { get; private set; }

    public Priority PreviousPriority { get; private set; }

    public Priority NewPriority { get; private set; }

    public Guid ChangedById { get; private set; }

    public string Reason { get; private set; } = string.Empty;

    private PriorityHistory()
    {
    }

    public PriorityHistory(
        Guid helpDeskRequestId,
        Priority previousPriority,
        Priority newPriority,
        Guid changedById,
        string reason)
    {
        HelpDeskRequestId = helpDeskRequestId;
        PreviousPriority = previousPriority;
        NewPriority = newPriority;
        ChangedById = changedById;
        Reason = reason;
    }
}
