using HelpDesk.Application.Common;
using HelpDesk.Application.Dtos;
using HelpDesk.Application.Interfaces;
using HelpDesk.Application.Rules;
using HelpDesk.Domain.Enums;
using HelpDesk.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace HelpDesk.Infrastructure.Services;

public sealed class DashboardService : IDashboardService
{
    private readonly HelpDeskDbContext _db;
    private readonly ICurrentUser _me;
    private readonly UserDirectory _dir;

    public DashboardService(HelpDeskDbContext db, ICurrentUser me, UserDirectory dir)
    {
        _db = db;
        _me = me;
        _dir = dir;
    }

    public async Task<AdminDashboardDto> GetAdminAsync(CancellationToken ct)
    {
        EnsureAdmin();
        var now = DateTimeOffset.UtcNow;
        var reqs = _db.HelpDeskRequests.AsNoTracking();

        var total = await reqs.CountAsync(ct);
        var unassigned = await reqs.CountAsync(r => r.AssigneeId == null && r.Status != RequestStatus.WaitingForApproval && r.Status != RequestStatus.Resolved, ct);
        var waiting = await reqs.CountAsync(r =>
            r.Status == RequestStatus.WaitingForApproval
            && r.SubCategory.RequiresApproval
            && r.RequesterId != _me.UserId
            && !r.IsConfidential, ct);
        var overdue = await reqs.CountAsync(r => r.DueAtUtc != null && r.DueAtUtc < now && r.Status != RequestStatus.Resolved, ct);
        var resolved = await reqs.CountAsync(r => r.Status == RequestStatus.Resolved, ct);

        var byStatus = (await reqs.GroupBy(r => r.Status).Select(g => new { g.Key, Count = g.Count() }).ToListAsync(ct))
            .OrderBy(x => x.Key).Select(x => new CountItem(StatusTransitionPolicy.Label(x.Key), x.Count)).ToList();

        var byPriority = (await reqs.GroupBy(r => r.Priority).Select(g => new { g.Key, Count = g.Count() }).ToListAsync(ct))
            .OrderBy(x => x.Key).Select(x => new CountItem(x.Key.ToString(), x.Count)).ToList();

        // Counts only: confidential sub-categories show a number, never any content.
        var bySub = (await reqs.GroupBy(r => r.SubCategory.Name).Select(g => new { g.Key, Count = g.Count() }).ToListAsync(ct))
            .OrderByDescending(x => x.Count).Select(x => new CountItem(x.Key, x.Count)).ToList();

        var assignees = await (
            from u in _db.Users
            join ur in _db.UserRoles on u.Id equals ur.UserId
            join r in _db.Roles on ur.RoleId equals r.Id
            where r.Name == Roles.Assignee && u.IsActive
            orderby u.FullName
            select new { u.Id, u.FullName, u.IsAvailable }).ToListAsync(ct);

        var perAssignee = await reqs.Where(r => r.AssigneeId != null)
            .GroupBy(r => r.AssigneeId!.Value)
            .Select(g => new
            {
                Id = g.Key,
                Open = g.Count(r => r.Status != RequestStatus.Resolved),
                Resolved = g.Count(r => r.Status == RequestStatus.Resolved),
                Overdue = g.Count(r => r.DueAtUtc != null && r.DueAtUtc < now && r.Status != RequestStatus.Resolved)
            }).ToListAsync(ct);

        var load = assignees.Select(a =>
        {
            var p = perAssignee.FirstOrDefault(x => x.Id == a.Id);
            return new AssigneeLoadItem(a.Id, a.FullName, a.IsAvailable, p?.Open ?? 0, p?.Resolved ?? 0, p?.Overdue ?? 0);
        }).ToList();

        var since = now.AddDays(-13).Date;
        var sinceOffset = new DateTimeOffset(since, TimeSpan.Zero);
        var created = await reqs.Where(r => r.CreatedAtUtc >= sinceOffset).Select(r => r.CreatedAtUtc).ToListAsync(ct);
        var done = await reqs.Where(r => r.ResolvedAtUtc != null && r.ResolvedAtUtc >= sinceOffset).Select(r => r.ResolvedAtUtc!.Value).ToListAsync(ct);

        var trend = Enumerable.Range(0, 14).Select(i =>
        {
            var day = since.AddDays(i);
            return new TrendPoint(
                day.ToString("yyyy-MM-dd"),
                created.Count(c => c.UtcDateTime.Date == day),
                done.Count(c => c.UtcDateTime.Date == day));
        }).ToList();

        return new AdminDashboardDto(total, unassigned, waiting, overdue, total - resolved, resolved,
            byStatus, byPriority, bySub, load, trend);
    }

    public async Task<MyDashboardDto> GetMineAsync(CancellationToken ct)
    {
        var uid = _me.UserId;
        var now = DateTimeOffset.UtcNow;

        IQueryable<HelpDesk.Domain.Entities.HelpDeskRequest> q = _db.HelpDeskRequests.AsNoTracking();
        q = _me.Role switch
        {
            Roles.Assignee => q.Where(r => r.AssigneeId == uid),
            Roles.HrManager => q.Where(r =>
                r.Status == RequestStatus.WaitingForApproval
                && r.SubCategory.RequiresApproval
                && r.RequesterId != uid
                && !r.IsConfidential),
            Roles.Admin => q,
            _ => q.Where(r => r.RequesterId == uid)
        };

        var pendingApprovals = q.Where(r =>
            r.Status == RequestStatus.WaitingForApproval
            && r.SubCategory.RequiresApproval);
        if (_me.Role == Roles.Admin)
            pendingApprovals = pendingApprovals.Where(r => r.RequesterId != uid && !r.IsConfidential);

        return new MyDashboardDto(
            _me.Role,
            await q.CountAsync(r => r.Status != RequestStatus.Resolved, ct),
            await pendingApprovals.CountAsync(ct),
            await q.CountAsync(r => r.Status == RequestStatus.Blocked, ct),
            await q.CountAsync(r => r.DueAtUtc != null && r.DueAtUtc < now && r.Status != RequestStatus.Resolved, ct),
            await q.CountAsync(r => r.Status == RequestStatus.Resolved, ct),
            await q.CountAsync(r => r.Status != RequestStatus.Resolved && (r.Priority == Priority.Critical || r.Priority == Priority.High), ct));
    }

    public async Task<IReadOnlyList<ActivityItemDto>> GetActivityAsync(int take, CancellationToken ct)
    {
        EnsureAdmin();
        take = Math.Clamp(take, 1, 100);

        var statuses = await (
            from h in _db.StatusHistories.AsNoTracking()
            join r in _db.HelpDeskRequests.AsNoTracking() on h.HelpDeskRequestId equals r.Id
            where h.PreviousStatus != h.NewStatus
            orderby h.CreatedAtUtc descending
            select new { h.CreatedAtUtc, h.ChangedById, r.Id, r.ReferenceNumber, r.IsConfidential, h.PreviousStatus, h.NewStatus, h.Reason })
            .Take(take).ToListAsync(ct);

        var priorities = await (
            from h in _db.PriorityHistories.AsNoTracking()
            join r in _db.HelpDeskRequests.AsNoTracking() on h.HelpDeskRequestId equals r.Id
            orderby h.CreatedAtUtc descending
            select new { h.CreatedAtUtc, h.ChangedById, r.Id, r.ReferenceNumber, r.IsConfidential, h.PreviousPriority, h.NewPriority })
            .Take(take).ToListAsync(ct);

        var assignments = await (
            from h in _db.AssignmentHistories.AsNoTracking()
            join r in _db.HelpDeskRequests.AsNoTracking() on h.HelpDeskRequestId equals r.Id
            orderby h.CreatedAtUtc descending
            select new { h.CreatedAtUtc, h.AssignedById, h.NewAssigneeId, r.Id, r.ReferenceNumber, r.IsConfidential })
            .Take(take).ToListAsync(ct);

        var ids = statuses.Select(s => s.ChangedById)
            .Concat(priorities.Select(p => p.ChangedById))
            .Concat(assignments.SelectMany(a => new[] { a.AssignedById, a.NewAssigneeId }));
        var users = await _dir.GetAsync(ids, ct);

        var items = new List<ActivityItemDto>();

        items.AddRange(statuses.Select(s => new ActivityItemDto(
            "status", s.CreatedAtUtc, UserDirectory.NameOf(users, s.ChangedById), s.Id, s.ReferenceNumber,
            s.IsConfidential
                ? "Status updated (confidential)"
                : $"{StatusTransitionPolicy.Label(s.PreviousStatus)} to {StatusTransitionPolicy.Label(s.NewStatus)}")));

        items.AddRange(priorities.Select(p => new ActivityItemDto(
            "priority", p.CreatedAtUtc, UserDirectory.NameOf(users, p.ChangedById), p.Id, p.ReferenceNumber,
            p.IsConfidential ? "Priority updated (confidential)" : $"Priority {p.PreviousPriority} to {p.NewPriority}")));

        items.AddRange(assignments.Select(a => new ActivityItemDto(
            "assignment", a.CreatedAtUtc, UserDirectory.NameOf(users, a.AssignedById), a.Id, a.ReferenceNumber,
            a.IsConfidential ? "Assignment updated (confidential)" : $"Assigned to {UserDirectory.NameOf(users, a.NewAssigneeId)}")));

        return items.OrderByDescending(i => i.At).Take(take).ToList();
    }

    private void EnsureAdmin()
    {
        if (_me.Role != Roles.Admin) throw new ForbiddenException("Only an Admin can see this.");
    }
}
