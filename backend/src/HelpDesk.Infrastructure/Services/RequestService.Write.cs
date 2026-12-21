using System.Text.Json;
using HelpDesk.Application.Common;
using HelpDesk.Application.Dtos;
using HelpDesk.Application.Interfaces;
using HelpDesk.Application.Rules;
using HelpDesk.Domain.Entities;
using HelpDesk.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace HelpDesk.Infrastructure.Services;

public sealed partial class RequestService
{
    private const int MaxFilesPerRequest = 5;
    private const int MaxAttachmentsTotal = 15;

    // One reference number at a time (single API instance). The unique index is the safety net.
    private static readonly SemaphoreSlim ReferenceLock = new(1, 1);

    // -------------------------------------------------------------- create

    public async Task<RequestDetailDto> CreateAsync(CreateRequestDto dto, IReadOnlyList<FileUpload> files, CancellationToken ct)
    {
        if (_me.Role == Roles.Assignee)
            throw new ForbiddenException("HR assignees handle requests. Ask an Admin if you need to raise one.");

        var sub = await _db.SubCategories.FirstOrDefaultAsync(s => s.Id == dto.SubCategoryId, ct);
        if (sub is null || !sub.IsActive)
            throw new RequestValidationException("subCategoryId", "Choose an available request type.");

        var now = DateTimeOffset.UtcNow;
        var confidential = sub.IsConfidential || sub.FormType == FormType.Grievance;
        var priority = PriorityRules.ResolveInitial(sub.DefaultPriority, dto.Priority, confidential, sub.FormType);
        var details = RequestDetailsRules.Validate(sub.FormType, dto.Details, DateOnly.FromDateTime(now.UtcDateTime));

        var needsFile = sub.RequiresAttachment || sub.FormType == FormType.RecordUpdate;
        if (needsFile && files.Count == 0)
            throw new RequestValidationException("attachments", "Attach a supporting document to submit this request.");
        if (files.Count > MaxFilesPerRequest)
            throw new RequestValidationException("attachments", $"You can attach up to {MaxFilesPerRequest} files.");

        var stored = new List<StoredFile>();
        HelpDeskRequest request;
        Guid? assignedTo = null;

        try
        {
            foreach (var f in files) stored.Add(await _store.SaveAsync(f, ct));

            await ReferenceLock.WaitAsync(ct);
            try
            {
                var reference = await NextReferenceAsync(now, ct);
                request = new HelpDeskRequest(
                    reference, dto.Title.Trim(), dto.Description.Trim(), _me.UserId, sub.Id, priority, confidential,
                    details.Count > 0 ? JsonSerializer.Serialize(details) : null);
                request.SetDueDate(_calc.AddWorkingDays(now, sub.SlaWorkingDays));

                _db.HelpDeskRequests.Add(request);
                _db.StatusHistories.Add(new StatusHistory(request.Id, RequestStatus.New, RequestStatus.New, _me.UserId, "Request created"));

                for (var i = 0; i < stored.Count; i++)
                {
                    _db.RequestAttachments.Add(new RequestAttachment(
                        request.Id, _me.UserId, stored[i].SafeName, stored[i].StoredName,
                        ContentTypeFor(stored[i].SafeName), stored[i].Length));
                }

                if (sub.RequiresApproval)
                {
                    _db.RequestApprovals.Add(new RequestApproval(request.Id, _me.UserId));
                    request.SetStatus(RequestStatus.WaitingForApproval);
                    _db.StatusHistories.Add(new StatusHistory(
                        request.Id, RequestStatus.New, RequestStatus.WaitingForApproval, Guid.Empty, "Waiting for HR Manager approval"));
                }
                else
                {
                    assignedTo = await _assign.TryAutoAssignAsync(request, ct);
                }

                await _db.SaveChangesAsync(ct);
            }
            finally
            {
                ReferenceLock.Release();
            }
        }
        catch
        {
            foreach (var s in stored) _store.Delete(s.StoredName);
            throw;
        }

        // Emails run after the data is saved and can never fail the request.
        await NotifyAsync(NotificationEvent.Created, request, await EmailsAsync(new[] { request.RequesterId }, ct), ct);

        if (sub.RequiresApproval)
            await NotifyAsync(NotificationEvent.ApprovalRequested, request, await _dir.EmailsForRoleAsync(Roles.HrManager, ct), ct);
        else if (assignedTo.HasValue)
            await NotifyAsync(NotificationEvent.Assigned, request, await EmailsAsync(new[] { assignedTo.Value }, ct), ct);
        else
            await NotifyAsync(NotificationEvent.NoAssigneeAvailable, request, await _dir.EmailsForRoleAsync(Roles.Admin, ct), ct);

        return await GetAsync(request.Id, ct);
    }

    private async Task<string> NextReferenceAsync(DateTimeOffset now, CancellationToken ct)
    {
        var prefix = $"HR-{now.Year}-";
        var last = await _db.HelpDeskRequests
            .Where(r => r.ReferenceNumber.StartsWith(prefix))
            .OrderByDescending(r => r.ReferenceNumber.Length)
            .ThenByDescending(r => r.ReferenceNumber)
            .Select(r => r.ReferenceNumber)
            .FirstOrDefaultAsync(ct);

        var next = 1;
        if (last is not null && int.TryParse(last[prefix.Length..], out var n)) next = n + 1;
        return $"{prefix}{next:D4}";
    }

    // -------------------------------------------------------------- status

    public async Task<RequestDetailDto> ChangeStatusAsync(Guid id, ChangeStatusDto dto, CancellationToken ct)
    {
        var r = await LoadAsync(id, ct);
        var actor = HandlerActor(r);

        if (dto.Status == RequestStatus.WaitingForApproval && !r.SubCategory.RequiresApproval)
            throw new ConflictException("This request type does not require manager approval.");
        if (r.Status == RequestStatus.WaitingForApproval)
            throw new ConflictException("This request is waiting for a manager's decision. Approve or reject it instead.");
        if (dto.Status == RequestStatus.Reopened)
            throw new ConflictException("Only the requester or an Admin can reopen a resolved request.");

        var check = StatusTransitionPolicy.Evaluate(r.Status, dto.Status, actor);
        if (!check.IsAllowed)
        {
            throw check.Outcome == TransitionOutcome.InvalidTransition
                ? new ConflictException(check.Message!)
                : new ForbiddenException(check.Message!);
        }

        if (dto.Status == RequestStatus.InProgress && r.AssigneeId is null)
            throw new ConflictException("Assign the request to someone before starting work.");

        if (dto.Status == RequestStatus.Resolved
            && r.SubCategory.FormType == FormType.EmploymentLetter
            && !await _db.RequestAttachments.AnyAsync(a => a.HelpDeskRequestId == r.Id && a.IsOutput, ct))
        {
            throw new ConflictException("Upload the finished letter before resolving this request.");
        }

        var from = r.Status;
        r.SetStatus(dto.Status);
        _db.StatusHistories.Add(new StatusHistory(r.Id, from, dto.Status, _me.UserId, dto.Reason?.Trim()));

        var needsApprovalMail = false;
        if (dto.Status == RequestStatus.WaitingForApproval
            && !await _db.RequestApprovals.AnyAsync(a => a.HelpDeskRequestId == r.Id && a.Status == ApprovalStatus.Pending, ct))
        {
            _db.RequestApprovals.Add(new RequestApproval(r.Id, r.RequesterId));
            needsApprovalMail = true;
        }

        await _db.SaveChangesAsync(ct);

        var ev = dto.Status == RequestStatus.Resolved ? NotificationEvent.Resolved : NotificationEvent.StatusChanged;
        await NotifyAsync(ev, r, await EmailsAsync(new[] { r.RequesterId }, ct), ct, dto.Reason);
        if (needsApprovalMail)
            await NotifyAsync(NotificationEvent.ApprovalRequested, r, await _dir.EmailsForRoleAsync(Roles.HrManager, ct), ct);

        return await BuildDetailAsync(r, ct);
    }

    public async Task<RequestDetailDto> ReopenAsync(Guid id, ReopenDto dto, CancellationToken ct)
    {
        var r = await LoadAsync(id, ct);

        TransitionActor actor;
        if (_me.Role == Roles.Admin) actor = TransitionActor.Admin;
        else if (r.RequesterId == _me.UserId) actor = TransitionActor.Requester;
        else throw new ForbiddenException("Only the person who raised this request can reopen it.");

        var check = StatusTransitionPolicy.Evaluate(r.Status, RequestStatus.Reopened, actor);
        if (!check.IsAllowed)
        {
            throw check.Outcome == TransitionOutcome.InvalidTransition
                ? new ConflictException("Only a resolved request can be reopened.")
                : new ForbiddenException(check.Message!);
        }

        var lastApproval = await _db.RequestApprovals.Where(a => a.HelpDeskRequestId == r.Id)
            .OrderByDescending(a => a.CreatedAtUtc).FirstOrDefaultAsync(ct);
        if (lastApproval?.Status == ApprovalStatus.Rejected)
            throw new ConflictException("This request was rejected. Please raise a new request instead.");

        _db.StatusHistories.Add(new StatusHistory(r.Id, RequestStatus.Resolved, RequestStatus.Reopened, _me.UserId, dto.Reason.Trim()));
        r.SetStatus(RequestStatus.Reopened);

        // Keep the same assignee when they are still active and available, otherwise pick again.
        var keep = false;
        if (r.AssigneeId.HasValue)
        {
            var a = await _dir.GetOneAsync(r.AssigneeId.Value, ct);
            keep = a is { IsActive: true, IsAvailable: true };
        }

        if (!keep)
        {
            r.AssignTo(null);
            await _assign.TryAutoAssignAsync(r, ct);
        }

        if (r.AssigneeId.HasValue)
        {
            r.SetStatus(RequestStatus.InProgress);
            _db.StatusHistories.Add(new StatusHistory(r.Id, RequestStatus.Reopened, RequestStatus.InProgress, Guid.Empty, "Back to the assignee"));
        }

        await _db.SaveChangesAsync(ct);

        var to = new List<Guid> { r.RequesterId };
        if (r.AssigneeId.HasValue) to.Add(r.AssigneeId.Value);
        await NotifyAsync(NotificationEvent.Reopened, r, await EmailsAsync(to, ct), ct, dto.Reason);

        if (!r.AssigneeId.HasValue)
            await NotifyAsync(NotificationEvent.NoAssigneeAvailable, r, await _dir.EmailsForRoleAsync(Roles.Admin, ct), ct);

        return await BuildDetailAsync(r, ct);
    }

    // ------------------------------------------------------------ priority

    public async Task<RequestDetailDto> ChangePriorityAsync(Guid id, ChangePriorityDto dto, CancellationToken ct)
    {
        var r = await LoadAsync(id, ct);
        HandlerActor(r);

        if (r.Status == RequestStatus.Resolved)
            throw new ConflictException("A resolved request cannot be changed. Reopen it first.");

        PriorityRules.ValidateChange(r.Priority, dto.Priority, dto.Reason, r.IsConfidential, r.SubCategory.FormType);

        var old = r.Priority;
        r.SetPriority(dto.Priority);
        _db.PriorityHistories.Add(new PriorityHistory(r.Id, old, dto.Priority, _me.UserId, dto.Reason.Trim()));
        await _db.SaveChangesAsync(ct);

        return await BuildDetailAsync(r, ct);
    }

    // ---------------------------------------------------------- assignment

    public async Task<RequestDetailDto> AssignAsync(Guid id, AssignDto dto, CancellationToken ct)
    {
        if (_me.Role != Roles.Admin) throw new ForbiddenException("Only an Admin can assign requests.");

        var r = await LoadAsync(id, ct);
        if (r.Status == RequestStatus.Resolved)
            throw new ConflictException("A resolved request cannot be reassigned.");
        if (r.Status == RequestStatus.WaitingForApproval)
            throw new ConflictException("Nobody works on this request until it is approved.");

        var target = await _dir.GetOneAsync(dto.AssigneeId, ct);
        if (target is null || !target.IsActive)
            throw new ConflictException("That user is inactive or does not exist.");
        if (target.Role != Roles.Assignee)
            throw new ConflictException("Requests can only be assigned to users with the Assignee role.");
        if (r.AssigneeId == dto.AssigneeId)
            throw new ConflictException("The request is already assigned to this person.");

        var mapped = await _db.AssigneeSubCategories.AnyAsync(m => m.UserId == dto.AssigneeId && m.SubCategoryId == r.SubCategoryId, ct);
        if (!mapped && !dto.Force)
            throw new ConflictException($"{target.FullName} is not mapped to {r.SubCategory.Name}. Confirm to assign anyway.");

        var previous = r.AssigneeId;
        r.AssignTo(dto.AssigneeId);
        _db.AssignmentHistories.Add(new AssignmentHistory(r.Id, previous, dto.AssigneeId, _me.UserId, dto.Reason?.Trim(), false));

        var user = await _db.Users.FirstAsync(u => u.Id == dto.AssigneeId, ct);
        user.LastAssignedAtUtc = DateTimeOffset.UtcNow;

        await _db.SaveChangesAsync(ct);
        await NotifyAsync(NotificationEvent.Assigned, r, new List<string> { target.Email }, ct, dto.Reason);

        return await BuildDetailAsync(r, ct);
    }

    // ------------------------------------------------------------ approval

    public async Task<RequestDetailDto> DecideApprovalAsync(Guid id, DecisionDto dto, CancellationToken ct)
    {
        var r = await LoadAsync(id, ct);

        ApprovalPolicy.EnsureCanDecide(_me.UserId, _me.Role, r.RequesterId);

        var approval = await _db.RequestApprovals
            .Where(a => a.HelpDeskRequestId == r.Id && a.Status == ApprovalStatus.Pending)
            .OrderByDescending(a => a.CreatedAtUtc).FirstOrDefaultAsync(ct);

        if (approval is null || r.Status != RequestStatus.WaitingForApproval)
            throw new ConflictException("This request is not waiting for a decision.");

        var from = r.Status;
        var assignedNow = false;
        var unassigned = false;

        if (dto.Approve)
        {
            approval.Approve(_me.UserId, dto.Reason?.Trim());

            if (r.AssigneeId is null)
                assignedNow = await _assign.TryAutoAssignAsync(r, ct) is not null;

            var to = r.AssigneeId.HasValue ? RequestStatus.InProgress : RequestStatus.New;
            unassigned = !r.AssigneeId.HasValue;
            r.SetStatus(to);
            _db.StatusHistories.Add(new StatusHistory(r.Id, from, to, _me.UserId,
                unassigned ? "Approved. Waiting for an HR assignee." : "Approved"));
        }
        else
        {
            approval.Reject(_me.UserId, dto.Reason!.Trim());
            r.SetStatus(RequestStatus.Resolved);
            _db.StatusHistories.Add(new StatusHistory(r.Id, from, RequestStatus.Resolved, _me.UserId,
                $"Rejected: {dto.Reason!.Trim()}"));
        }

        await _db.SaveChangesAsync(ct);

        await NotifyAsync(NotificationEvent.ApprovalDecided, r, await EmailsAsync(new[] { r.RequesterId }, ct), ct,
            dto.Approve ? "Approved" : $"Rejected: {dto.Reason}");

        if (assignedNow && r.AssigneeId.HasValue)
            await NotifyAsync(NotificationEvent.Assigned, r, await EmailsAsync(new[] { r.AssigneeId.Value }, ct), ct);
        if (unassigned)
            await NotifyAsync(NotificationEvent.NoAssigneeAvailable, r, await _dir.EmailsForRoleAsync(Roles.Admin, ct), ct);

        return await BuildDetailAsync(r, ct);
    }

    // ------------------------------------------------------------ comments

    public async Task<CommentDto> AddCommentAsync(Guid id, AddCommentDto dto, CancellationToken ct)
    {
        var r = await LoadAsync(id, ct);

        var owner = r.RequesterId == _me.UserId;
        var assigned = _me.Role == Roles.Assignee && r.AssigneeId == _me.UserId;
        var admin = _me.Role == Roles.Admin;
        if (!owner && !assigned && !admin)
            throw new ForbiddenException("You cannot comment on this request.");

        if (dto.IsInternal && (!(assigned || admin) || owner))
            throw new ForbiddenException("Only HR can write internal notes.");

        if (!dto.IsInternal && r.Status == RequestStatus.Resolved)
            throw new ConflictException("This request is resolved. Reopen it to continue the conversation.");

        var comment = new RequestComment(r.Id, _me.UserId, dto.Content.Trim(), dto.IsInternal);
        _db.RequestComments.Add(comment);

        // When the requester answers a question, work can continue straight away.
        var resumed = false;
        if (!dto.IsInternal && owner && r.Status == RequestStatus.Blocked)
        {
            r.SetStatus(RequestStatus.InProgress);
            _db.StatusHistories.Add(new StatusHistory(r.Id, RequestStatus.Blocked, RequestStatus.InProgress, _me.UserId, "Requester replied"));
            resumed = true;
        }

        await _db.SaveChangesAsync(ct);

        if (resumed && r.AssigneeId.HasValue)
            await NotifyAsync(NotificationEvent.StatusChanged, r, await EmailsAsync(new[] { r.AssigneeId.Value }, ct), ct, "The requester replied.");

        var author = await _dir.GetOneAsync(_me.UserId, ct);
        return new CommentDto(comment.Id, _me.UserId, author?.FullName ?? _me.Name, author?.Role ?? _me.Role,
            comment.Content, comment.IsInternal, comment.CreatedAtUtc);
    }

    // --------------------------------------------------------- attachments

    public async Task<AttachmentDto> UploadAttachmentAsync(Guid id, FileUpload file, bool isOutput, CancellationToken ct)
    {
        var r = await LoadAsync(id, ct);

        var owner = r.RequesterId == _me.UserId;
        var handler = _me.Role == Roles.Admin || (_me.Role == Roles.Assignee && r.AssigneeId == _me.UserId);

        if (isOutput)
        {
            if (!handler) throw new ForbiddenException("Only the assignee can upload the finished document.");
            if (r.Status is not (RequestStatus.InProgress or RequestStatus.Blocked or RequestStatus.Reopened))
                throw new ConflictException("Start work on the request before uploading the finished document.");
        }
        else
        {
            if (!owner && !handler) throw new ForbiddenException("You cannot add files to this request.");
            if (r.Status == RequestStatus.Resolved)
                throw new ConflictException("This request is resolved. Reopen it to add files.");
        }

        var count = await _db.RequestAttachments.CountAsync(a => a.HelpDeskRequestId == r.Id, ct);
        if (count >= MaxAttachmentsTotal)
            throw new ConflictException($"A request can have up to {MaxAttachmentsTotal} files.");

        var pdfOnly = isOutput && r.SubCategory.FormType == FormType.EmploymentLetter;
        var saved = await _store.SaveAsync(file, ct, pdfOnly);

        try
        {
            var att = new RequestAttachment(r.Id, _me.UserId, saved.SafeName, saved.StoredName,
                ContentTypeFor(saved.SafeName), saved.Length, isOutput);
            _db.RequestAttachments.Add(att);
            await _db.SaveChangesAsync(ct);

            var who = await _dir.GetOneAsync(_me.UserId, ct);
            return new AttachmentDto(att.Id, att.FileName, att.ContentType, att.FileSizeInBytes, att.IsOutput,
                _me.UserId, who?.FullName ?? _me.Name, att.CreatedAtUtc);
        }
        catch
        {
            _store.Delete(saved.StoredName);
            throw;
        }
    }

    public async Task<FileDownload> DownloadAttachmentAsync(Guid id, Guid attachmentId, CancellationToken ct)
    {
        var r = await LoadAsync(id, ct); // same visibility rule as the request, including confidential ones

        var att = await _db.RequestAttachments.AsNoTracking()
            .FirstOrDefaultAsync(a => a.Id == attachmentId && a.HelpDeskRequestId == r.Id, ct)
            ?? throw new NotFoundException("File not found.");

        return new FileDownload(_store.Open(att.StoragePath), att.ContentType, att.FileName);
    }

    // ------------------------------------------------------------------ AI

    public async Task<AiDraftDto> GenerateLetterDraftAsync(Guid id, CancellationToken ct)
    {
        var r = await LoadAsync(id, ct);
        HandlerActor(r);

        ConfidentialityGuard.EnsureAiAllowed(r.IsConfidential || r.SubCategory.IsConfidential);

        if (r.SubCategory.FormType != FormType.EmploymentLetter)
            throw new ConflictException("Drafts are only available for employment letter requests.");
        if (r.Status is not (RequestStatus.InProgress or RequestStatus.Reopened or RequestStatus.Blocked))
            throw new ConflictException("Start work on the request before generating a draft.");

        var d = string.IsNullOrWhiteSpace(r.DetailsJson)
            ? new Dictionary<string, string>()
            : JsonSerializer.Deserialize<Dictionary<string, string>>(r.DetailsJson) ?? new Dictionary<string, string>();

        var requester = await _dir.GetOneAsync(r.RequesterId, ct);

        // Minimum data only: name, letter type, purpose, addressee. Never the title or description.
        var input = new AiLetterInput(
            requester?.FullName ?? "the employee",
            d.GetValueOrDefault("letterType") ?? "employment verification",
            d.GetValueOrDefault("purpose") ?? string.Empty,
            d.GetValueOrDefault("addressedTo") ?? string.Empty);

        return await _ai.GenerateLetterDraftAsync(input, r.IsConfidential, ct);
    }

    // ------------------------------------------------------------- helpers

    private TransitionActor HandlerActor(HelpDeskRequest r)
    {
        if (_me.Role == Roles.Admin) return TransitionActor.Admin;
        if (_me.Role == Roles.Assignee && r.AssigneeId == _me.UserId) return TransitionActor.Assignee;
        throw new ForbiddenException("Only the assignee or an Admin can do that.");
    }

    private async Task<List<string>> EmailsAsync(IEnumerable<Guid> userIds, CancellationToken ct)
    {
        var map = await _dir.GetAsync(userIds, ct);
        return map.Values.Where(u => u.Email.Length > 0).Select(u => u.Email).ToList();
    }

    private Task NotifyAsync(NotificationEvent ev, HelpDeskRequest r, List<string> to, CancellationToken ct, string? note = null) =>
        _notify.SendAsync(new NotificationMessage(
            ev, r.Id, r.ReferenceNumber, StatusTransitionPolicy.Label(r.Status), r.IsConfidential, r.Title, to, note), ct);

    private static string ContentTypeFor(string fileName) => Path.GetExtension(fileName).ToLowerInvariant() switch
    {
        ".pdf" => "application/pdf",
        ".png" => "image/png",
        ".jpg" or ".jpeg" => "image/jpeg",
        ".docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        _ => "application/octet-stream"
    };
}
