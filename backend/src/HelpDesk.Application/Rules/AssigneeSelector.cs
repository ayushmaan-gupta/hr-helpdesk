namespace HelpDesk.Application.Rules;

public sealed record AssigneeCandidate(
    Guid UserId,
    int OpenRequests,
    DateTimeOffset? LastAssignedAtUtc,
    bool IsActive,
    bool IsAvailable);

/// <summary>Picks the available assignee with the fewest open requests. Ties go to whoever was assigned longest ago.</summary>
public static class AssigneeSelector
{
    public static Guid? Select(IEnumerable<AssigneeCandidate> candidates) =>
        candidates
            .Where(c => c.IsActive && c.IsAvailable)
            .OrderBy(c => c.OpenRequests)
            .ThenBy(c => c.LastAssignedAtUtc ?? DateTimeOffset.MinValue)
            .ThenBy(c => c.UserId)
            .Select(c => (Guid?)c.UserId)
            .FirstOrDefault();
}
