using HelpDesk.Application.Common;

namespace HelpDesk.Application.Rules;

public static class ApprovalPolicy
{
    /// <summary>Only HR Manager or Admin may decide, and never on their own request.</summary>
    public static void EnsureCanDecide(Guid userId, string role, Guid requesterId)
    {
        if (role != Roles.HrManager && role != Roles.Admin)
            throw new ForbiddenException("Only an HR Manager or Admin can approve or reject requests.");

        if (userId == requesterId)
            throw new ForbiddenException("You cannot approve or reject your own request.");
    }
}
