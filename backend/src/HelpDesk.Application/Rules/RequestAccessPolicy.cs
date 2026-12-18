using HelpDesk.Application.Common;

namespace HelpDesk.Application.Rules;

public sealed record RequestAccessInfo(Guid RequesterId, Guid? AssigneeId, bool IsConfidential, bool RequiresApproval);

/// <summary>
/// Who may see a request. Anyone who may not gets a 404 (not 403) so the existence of the request is not revealed.
/// </summary>
public static class RequestAccessPolicy
{
    public static bool CanView(Guid userId, string role, RequestAccessInfo r)
    {
        if (role == Roles.Admin) return true;
        if (r.RequesterId == userId) return true;

        return role switch
        {
            Roles.Assignee => r.AssigneeId == userId,
            Roles.HrManager => !r.IsConfidential && r.RequiresApproval,
            _ => false
        };
    }
}
