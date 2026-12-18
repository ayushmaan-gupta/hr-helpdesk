using HelpDesk.Application.Rules;
using HelpDesk.Domain.Entities;
using HelpDesk.Domain.Enums;
using HelpDesk.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace HelpDesk.Infrastructure.Services;

/// <summary>Auto-assignment: available assignee mapped to the sub-category with the fewest open requests.</summary>
public sealed class AssignmentEngine
{
    private readonly HelpDeskDbContext _db;

    public AssignmentEngine(HelpDeskDbContext db) => _db = db;

    /// <summary>Assigns the request (and records history) or returns null when nobody is available. Does not save.</summary>
    public async Task<Guid?> TryAutoAssignAsync(HelpDeskRequest request, CancellationToken ct)
    {
        var mapped = await (
            from m in _db.AssigneeSubCategories
            join u in _db.Users on m.UserId equals u.Id
            where m.SubCategoryId == request.SubCategoryId && u.IsActive && u.IsAvailable
            select new { u.Id, u.LastAssignedAtUtc }).ToListAsync(ct);

        if (mapped.Count == 0) return null;

        var ids = mapped.Select(m => m.Id).ToList();
        var open = await _db.HelpDeskRequests
            .Where(r => r.AssigneeId != null && ids.Contains(r.AssigneeId.Value) && r.Status != RequestStatus.Resolved)
            .GroupBy(r => r.AssigneeId!.Value)
            .Select(g => new { UserId = g.Key, Count = g.Count() })
            .ToListAsync(ct);

        var candidates = mapped.Select(m => new AssigneeCandidate(
            m.Id,
            open.FirstOrDefault(o => o.UserId == m.Id)?.Count ?? 0,
            m.LastAssignedAtUtc,
            true,
            true));

        var chosen = AssigneeSelector.Select(candidates);
        if (chosen is null) return null;

        var previous = request.AssigneeId;
        request.AssignTo(chosen.Value);
        _db.AssignmentHistories.Add(new AssignmentHistory(request.Id, previous, chosen.Value, Guid.Empty, "Auto-assigned by workload", true));

        var user = await _db.Users.FirstAsync(u => u.Id == chosen.Value, ct);
        user.LastAssignedAtUtc = DateTimeOffset.UtcNow;

        return chosen;
    }
}
