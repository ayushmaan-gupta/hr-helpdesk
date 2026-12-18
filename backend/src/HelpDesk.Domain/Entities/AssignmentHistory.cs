
using HelpDesk.Domain.Common;

namespace HelpDesk.Domain.Entities;

public class AssignmentHistory : BaseEntity
{
    public Guid HelpDeskRequestId { get; private set; }

    public Guid? PreviousAssigneeId { get; private set; }

    public Guid NewAssigneeId { get; private set; }

    public Guid AssignedById { get; private set; }

    public string? Reason { get; private set; }

    public bool IsAutomaticAssignment { get; private set; }

    private AssignmentHistory()
    {
    }

    public AssignmentHistory(
        Guid helpDeskRequestId,
        Guid? previousAssigneeId,
        Guid newAssigneeId,
        Guid assignedById,
        string? reason = null,
        bool isAutomaticAssignment = false)
    {
        HelpDeskRequestId = helpDeskRequestId;
        PreviousAssigneeId = previousAssigneeId;
        NewAssigneeId = newAssigneeId;
        AssignedById = assignedById;
        Reason = reason;
        IsAutomaticAssignment = isAutomaticAssignment;
    }
}
