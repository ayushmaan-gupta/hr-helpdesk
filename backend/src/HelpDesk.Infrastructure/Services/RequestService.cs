using System.Linq.Expressions;
using System.Text.Json;
using HelpDesk.Application.Common;
using HelpDesk.Application.Dtos;
using HelpDesk.Application.Interfaces;
using HelpDesk.Application.Rules;
using HelpDesk.Domain.Entities;
using HelpDesk.Domain.Enums;
using HelpDesk.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace HelpDesk.Infrastructure.Services;

/// <summary>Reading: lists, details, permissions. Writing lives in RequestService.Write.cs.</summary>
public sealed partial class RequestService : IRequestService
{
    private readonly HelpDeskDbContext _db;
    private readonly ICurrentUser _me;
    private readonly INotificationService _notify;
    private readonly IAiAssistantService _ai;
    private readonly AssignmentEngine _assign;
    private readonly AttachmentStore _store;
    private readonly UserDirectory _dir;
    private readonly WorkingDayCalculator _calc;
    private readonly ILogger<RequestService> _log;

    public RequestService(
        HelpDeskDbContext db,
        ICurrentUser me,
        INotificationService notify,
        IAiAssistantService ai,
        AssignmentEngine assign,
        AttachmentStore store,
        UserDirectory dir,
        WorkingDayCalculator calc,
        ILogger<RequestService> log)
    {
        _db = db;
        _me = me;
        _notify = notify;
        _ai = ai;
        _assign = assign;
        _store = store;
        _dir = dir;
        _calc = calc;
        _log = log;
    }

    // ---------------------------------------------------------------- list

    public async Task<PagedResult<RequestListItemDto>> ListAsync(string scope, RequestQuery query, CancellationToken ct)
    {
        var uid = _me.UserId;
        var q = _db.HelpDeskRequests.AsNoTracking().Include(r => r.SubCategory).AsQueryable();

        switch (scope)
        {
            case "my":
                q = q.Where(r => r.RequesterId == uid);
                break;
            case "assigned":
                if (_me.Role != Roles.Assignee && _me.Role != Roles.Admin)
                    throw new ForbiddenException("Only HR assignees can see assigned requests.");
                q = q.Where(r => r.AssigneeId == uid);
                break;
            case "approvals":
                if (_me.Role != Roles.HrManager && _me.Role != Roles.Admin)
                    throw new ForbiddenException("Only an HR Manager or Admin can see pending approvals.");
                q = q.Where(r => r.Status == RequestStatus.WaitingForApproval
                    && r.SubCategory.RequiresApproval
                    && r.RequesterId != uid
                    && !r.IsConfidential);
                break;
            case "accessible":
                q = ApplyVisibility(q);
                break;
            default:
                throw new RequestValidationException("scope", "Unknown list type.");
        }

        if (query.Status.HasValue) q = q.Where(r => r.Status == query.Status.Value);
        if (query.SubCategoryId.HasValue) q = q.Where(r => r.SubCategoryId == query.SubCategoryId.Value);
        if (query.Priority.HasValue) q = q.Where(r => r.Priority == query.Priority.Value);
        if (query.HighPriority == true) q = q.Where(r => r.Priority == Priority.High || r.Priority == Priority.Critical);
        if (query.From.HasValue) { var from = query.From.Value.ToUniversalTime(); q = q.Where(r => r.CreatedAtUtc >= from); }
        if (query.To.HasValue) { var to = query.To.Value.ToUniversalTime(); q = q.Where(r => r.CreatedAtUtc <= to); }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = "%" + query.Search.Trim().Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_") + "%";
            q = q.Where(r => EF.Functions.ILike(r.ReferenceNumber, term) || EF.Functions.ILike(r.Title, term));
        }

        // Admin-only filters
        if (_me.Role == Roles.Admin)
        {
            var now = DateTimeOffset.UtcNow;
            if (query.AssigneeId.HasValue) q = q.Where(r => r.AssigneeId == query.AssigneeId.Value);
            if (query.Unassigned == true)
                q = q.Where(r => r.AssigneeId == null && r.Status != RequestStatus.WaitingForApproval && r.Status != RequestStatus.Resolved);
            if (query.Overdue == true)
                q = q.Where(r => r.DueAtUtc != null && r.DueAtUtc < now && r.Status != RequestStatus.Resolved);
            if (query.WaitingApproval == true) q = q.Where(r => r.Status == RequestStatus.WaitingForApproval);
            if (query.Unresolved == true) q = q.Where(r => r.Status != RequestStatus.Resolved);
        }

        var total = await q.CountAsync(ct);

        var oldestFirstDefault = scope == "approvals" && string.IsNullOrWhiteSpace(query.SortBy);
        var desc = oldestFirstDefault ? false : !string.Equals(query.SortDir, "asc", StringComparison.OrdinalIgnoreCase);

        IOrderedQueryable<HelpDeskRequest> ordered = q.OrderBy(r =>
            r.Status == RequestStatus.New ? 0
            : r.Status == RequestStatus.InProgress ? 1
            : r.Status == RequestStatus.WaitingForApproval ? 2
            : r.Status == RequestStatus.Blocked || r.Status == RequestStatus.Reopened ? 3
            : r.Status == RequestStatus.Resolved ? 4 : 5);
        ordered = (query.SortBy ?? string.Empty).ToLowerInvariant() switch
        {
            "priority" => Order(ordered, r => r.Priority, desc),
            "status" => Order(ordered, r => r.Status, desc),
            "due" => Order(ordered, r => r.DueAtUtc, desc),
            "updated" => Order(ordered, r => r.UpdatedAtUtc ?? r.CreatedAtUtc, desc),
            "reference" => Order(ordered, r => r.ReferenceNumber, desc),
            _ => Order(ordered, r => r.CreatedAtUtc, desc)
        };

        var page = Math.Max(1, query.Page);
        var size = Math.Clamp(query.PageSize, 1, 100);
        var rows = await ordered.ThenBy(r => r.Id).Skip((page - 1) * size).Take(size).ToListAsync(ct);

        return new PagedResult<RequestListItemDto>(await ToListItemsAsync(rows, ct), total, page, size);
    }

    private static IOrderedQueryable<HelpDeskRequest> Order<TKey>(
        IOrderedQueryable<HelpDeskRequest> q, Expression<Func<HelpDeskRequest, TKey>> key, bool desc) =>
        desc ? q.ThenByDescending(key) : q.ThenBy(key);

    private IQueryable<HelpDeskRequest> ApplyVisibility(IQueryable<HelpDeskRequest> q)
    {
        var uid = _me.UserId;
        return _me.Role switch
        {
            Roles.Admin => q,
            Roles.Assignee => q.Where(r => r.AssigneeId == uid || r.RequesterId == uid),
            Roles.HrManager => q.Where(r => (r.SubCategory.RequiresApproval && !r.IsConfidential) || r.RequesterId == uid),
            _ => q.Where(r => r.RequesterId == uid)
        };
    }

    private async Task<List<RequestListItemDto>> ToListItemsAsync(IReadOnlyList<HelpDeskRequest> rows, CancellationToken ct)
    {
        if (rows.Count == 0) return [];

        var ids = rows.Select(r => r.Id).ToList();
        var userIds = rows.Select(r => r.RequesterId).Concat(rows.Where(r => r.AssigneeId.HasValue).Select(r => r.AssigneeId!.Value));
        var users = await _dir.GetAsync(userIds, ct);

        var approvals = await _db.RequestApprovals.AsNoTracking()
            .Where(a => ids.Contains(a.HelpDeskRequestId)).OrderBy(a => a.CreatedAtUtc).ToListAsync(ct);
        var latest = approvals.GroupBy(a => a.HelpDeskRequestId).ToDictionary(g => g.Key, g => g.Last());

        var now = DateTimeOffset.UtcNow;
        return rows.Select(r => ToItem(r, users, latest.GetValueOrDefault(r.Id), now)).ToList();
    }

    private RequestListItemDto ToItem(HelpDeskRequest r, Dictionary<Guid, UserInfo> users, RequestApproval? approval, DateTimeOffset now)
    {
        var resolved = r.Status == RequestStatus.Resolved;
        return new RequestListItemDto(
            r.Id,
            r.ReferenceNumber,
            r.Title,
            r.SubCategoryId,
            r.SubCategory.Name,
            r.Status,
            r.Priority,
            r.RequesterId,
            UserDirectory.NameOf(users, r.RequesterId),
            r.AssigneeId,
            r.AssigneeId.HasValue ? UserDirectory.NameOf(users, r.AssigneeId.Value) : null,
            r.IsConfidential,
            r.DueAtUtc,
            _calc.IsOverdue(r.DueAtUtc, now, resolved),
            resolved || !r.DueAtUtc.HasValue ? null : _calc.WorkingDaysUntil(now, r.DueAtUtc.Value),
            r.CreatedAtUtc,
            r.UpdatedAtUtc,
            approval?.Status);
    }

    // -------------------------------------------------------------- detail

    public async Task<RequestDetailDto> GetAsync(Guid id, CancellationToken ct)
    {
        var r = await LoadAsync(id, ct);
        return await BuildDetailAsync(r, ct);
    }

    /// <summary>Loads a request the user may see. Everyone else gets 404, so existence is never revealed.</summary>
    private async Task<HelpDeskRequest> LoadAsync(Guid id, CancellationToken ct)
    {
        var r = await _db.HelpDeskRequests.Include(x => x.SubCategory).FirstOrDefaultAsync(x => x.Id == id, ct);

        if (r is null || !RequestAccessPolicy.CanView(
                _me.UserId, _me.Role,
                new RequestAccessInfo(r.RequesterId, r.AssigneeId, r.IsConfidential, r.SubCategory.RequiresApproval)))
        {
            throw new NotFoundException("Request not found.");
        }

        return r;
    }

    private async Task<RequestDetailDto> BuildDetailAsync(HelpDeskRequest r, CancellationToken ct)
    {
        var seeInternal = _me.Role == Roles.Admin
            || (_me.Role == Roles.Assignee && r.AssigneeId == _me.UserId && r.RequesterId != _me.UserId);

        var commentsQ = _db.RequestComments.AsNoTracking().Where(c => c.HelpDeskRequestId == r.Id);
        if (!seeInternal) commentsQ = commentsQ.Where(c => !c.IsInternal);

        var comments = await commentsQ.OrderBy(c => c.CreatedAtUtc).ToListAsync(ct);
        var attachments = await _db.RequestAttachments.AsNoTracking().Where(a => a.HelpDeskRequestId == r.Id).OrderBy(a => a.CreatedAtUtc).ToListAsync(ct);
        var statuses = await _db.StatusHistories.AsNoTracking().Where(h => h.HelpDeskRequestId == r.Id).OrderBy(h => h.CreatedAtUtc).ToListAsync(ct);
        var priorities = await _db.PriorityHistories.AsNoTracking().Where(h => h.HelpDeskRequestId == r.Id).OrderBy(h => h.CreatedAtUtc).ToListAsync(ct);
        var assignments = await _db.AssignmentHistories.AsNoTracking().Where(h => h.HelpDeskRequestId == r.Id).OrderBy(h => h.CreatedAtUtc).ToListAsync(ct);
        var approval = await _db.RequestApprovals.AsNoTracking().Where(a => a.HelpDeskRequestId == r.Id).OrderByDescending(a => a.CreatedAtUtc).FirstOrDefaultAsync(ct);

        var ids = new List<Guid> { r.RequesterId };
        if (r.AssigneeId.HasValue) ids.Add(r.AssigneeId.Value);
        ids.AddRange(comments.Select(c => c.AuthorId));
        ids.AddRange(attachments.Select(a => a.UploadedById));
        ids.AddRange(statuses.Select(h => h.ChangedById));
        ids.AddRange(priorities.Select(h => h.ChangedById));
        ids.AddRange(assignments.SelectMany(h => new[] { h.AssignedById, h.NewAssigneeId, h.PreviousAssigneeId ?? Guid.Empty }));
        if (approval is not null)
        {
            ids.Add(approval.RequestedById);
            if (approval.ReviewedById.HasValue) ids.Add(approval.ReviewedById.Value);
        }
        var users = await _dir.GetAsync(ids, ct);

        string N(Guid g) => UserDirectory.NameOf(users, g);

        // A blocked reason is shown to the requester, but never for confidential requests.
        var hideReasons = r.IsConfidential && _me.UserId == r.RequesterId && _me.Role == Roles.Requester;

        var details = string.IsNullOrWhiteSpace(r.DetailsJson)
            ? new Dictionary<string, string>()
            : JsonSerializer.Deserialize<Dictionary<string, string>>(r.DetailsJson) ?? new Dictionary<string, string>();

        var item = ToItem(r, users, approval, DateTimeOffset.UtcNow);

        return new RequestDetailDto(
            item,
            r.Description,
            r.SubCategory.FormType,
            r.SubCategory.RequiresApproval,
            r.SubCategory.RequiresAttachment || r.SubCategory.FormType == FormType.RecordUpdate,
            details,
            r.ResolvedAtUtc,
            approval is null ? null : new ApprovalDto(
                approval.Status, N(approval.RequestedById),
                approval.ReviewedById.HasValue ? N(approval.ReviewedById.Value) : null,
                approval.DecisionComment, approval.ReviewedAtUtc),
            ComputePermissions(r, approval),
            comments.Select(c => new CommentDto(
                c.Id, c.AuthorId, N(c.AuthorId),
                users.TryGetValue(c.AuthorId, out var au) ? au.Role : string.Empty,
                c.Content, c.IsInternal, c.CreatedAtUtc)).ToList(),
            attachments.Select(a => new AttachmentDto(
                a.Id, a.FileName, a.ContentType, a.FileSizeInBytes, a.IsOutput, a.UploadedById, N(a.UploadedById), a.CreatedAtUtc)).ToList(),
            statuses.Select(h => new StatusHistoryDto(
                h.Id, h.PreviousStatus, h.NewStatus, h.ChangedById, N(h.ChangedById),
                hideReasons && h.NewStatus == RequestStatus.Blocked ? null : h.Reason, h.CreatedAtUtc)).ToList(),
            priorities.Select(h => new PriorityHistoryDto(
                h.Id, h.PreviousPriority, h.NewPriority, h.ChangedById, N(h.ChangedById), h.Reason, h.CreatedAtUtc)).ToList(),
            assignments.Select(h => new AssignmentHistoryDto(
                h.Id,
                h.PreviousAssigneeId.HasValue ? N(h.PreviousAssigneeId.Value) : null,
                N(h.NewAssigneeId), N(h.AssignedById), h.Reason, h.IsAutomaticAssignment, h.CreatedAtUtc)).ToList());
    }

    private RequestPermissionsDto ComputePermissions(HelpDeskRequest r, RequestApproval? approval)
    {
        var admin = _me.Role == Roles.Admin;
        var owner = r.RequesterId == _me.UserId;
        var assigned = _me.Role == Roles.Assignee && r.AssigneeId == _me.UserId;
        var handler = admin || assigned;
        var s = r.Status;

        var actor = admin ? TransitionActor.Admin : assigned ? TransitionActor.Assignee : (TransitionActor?)null;
        IReadOnlyList<RequestStatus> next = actor is null || s == RequestStatus.WaitingForApproval
            ? []
            : StatusTransitionPolicy.NextFor(s, actor.Value)
                .Where(t => t != RequestStatus.Reopened && t != RequestStatus.New)
                .Where(t => t != RequestStatus.WaitingForApproval || r.SubCategory.RequiresApproval)
                .ToList();

        var rejected = approval?.Status == ApprovalStatus.Rejected;
        var pendingApproval = approval?.Status == ApprovalStatus.Pending;
        var canWork = s == RequestStatus.InProgress || s == RequestStatus.Blocked || s == RequestStatus.Reopened;

        return new RequestPermissionsDto(
            next,
            CanReopen: s == RequestStatus.Resolved && (owner || admin) && !rejected,
            CanChangePriority: handler && s != RequestStatus.Resolved,
            CanAssign: admin && s != RequestStatus.Resolved && s != RequestStatus.WaitingForApproval,
            CanComment: (owner || handler) && s != RequestStatus.Resolved,
            CanAddInternalNote: handler && !owner,
            CanUploadSupporting: (owner || handler) && s != RequestStatus.Resolved,
            CanUploadOutput: handler && canWork,
            CanDecideApproval: s == RequestStatus.WaitingForApproval && pendingApproval
                && (_me.Role == Roles.HrManager || admin) && !owner,
            CanGenerateAiDraft: handler && canWork && !r.IsConfidential
                && r.SubCategory.FormType == FormType.EmploymentLetter);
    }
}
