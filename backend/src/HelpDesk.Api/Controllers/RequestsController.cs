using HelpDesk.Application.Common;
using HelpDesk.Application.Dtos;
using HelpDesk.Application.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace HelpDesk.Api.Controllers;

[ApiController]
[Route("api/requests")]
[Authorize]
public class RequestsController : ControllerBase
{
    private readonly IRequestService _requests;

    public RequestsController(IRequestService requests) => _requests = requests;

    // ---- lists -------------------------------------------------------

    /// <summary>Every request the current user is allowed to see (Admin: all).</summary>
    [HttpGet]
    public async Task<ActionResult<PagedResult<RequestListItemDto>>> List([FromQuery] RequestQuery query, CancellationToken ct) =>
        Ok(await _requests.ListAsync("accessible", query, ct));

    [HttpGet("my")]
    public async Task<ActionResult<PagedResult<RequestListItemDto>>> My([FromQuery] RequestQuery query, CancellationToken ct) =>
        Ok(await _requests.ListAsync("my", query, ct));

    [HttpGet("assigned")]
    [Authorize(Roles = $"{Roles.Assignee},{Roles.Admin}")]
    public async Task<ActionResult<PagedResult<RequestListItemDto>>> Assigned([FromQuery] RequestQuery query, CancellationToken ct) =>
        Ok(await _requests.ListAsync("assigned", query, ct));

    [HttpGet("approvals")]
    [Authorize(Roles = $"{Roles.HrManager},{Roles.Admin}")]
    public async Task<ActionResult<PagedResult<RequestListItemDto>>> Approvals([FromQuery] RequestQuery query, CancellationToken ct) =>
        Ok(await _requests.ListAsync("approvals", query, ct));

    // ---- one request -------------------------------------------------

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<RequestDetailDto>> Get(Guid id, CancellationToken ct) =>
        Ok(await _requests.GetAsync(id, ct));

    [HttpGet("{id:guid}/history")]
    public async Task<IActionResult> History(Guid id, CancellationToken ct)
    {
        var d = await _requests.GetAsync(id, ct);
        return Ok(new { d.StatusHistory, d.PriorityHistory, d.AssignmentHistory });
    }

    [HttpPost]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(30 * 1024 * 1024)]
    public async Task<ActionResult<RequestDetailDto>> Create(
        [FromForm] CreateRequestDto dto, [FromForm] List<IFormFile>? files, CancellationToken ct)
    {
        var uploads = (files ?? []).Select(ToUpload).ToList();
        var created = await _requests.CreateAsync(dto, uploads, ct);
        return CreatedAtAction(nameof(Get), new { id = created.Summary.Id }, created);
    }

    [HttpPatch("{id:guid}/status")]
    public async Task<ActionResult<RequestDetailDto>> ChangeStatus(Guid id, ChangeStatusDto dto, CancellationToken ct) =>
        Ok(await _requests.ChangeStatusAsync(id, dto, ct));

    [HttpPost("{id:guid}/reopen")]
    public async Task<ActionResult<RequestDetailDto>> Reopen(Guid id, ReopenDto dto, CancellationToken ct) =>
        Ok(await _requests.ReopenAsync(id, dto, ct));

    [HttpPatch("{id:guid}/priority")]
    public async Task<ActionResult<RequestDetailDto>> ChangePriority(Guid id, ChangePriorityDto dto, CancellationToken ct) =>
        Ok(await _requests.ChangePriorityAsync(id, dto, ct));

    [HttpPut("{id:guid}/assignee")]
    [Authorize(Roles = Roles.Admin)]
    public async Task<ActionResult<RequestDetailDto>> Assign(Guid id, AssignDto dto, CancellationToken ct) =>
        Ok(await _requests.AssignAsync(id, dto, ct));

    [HttpPost("{id:guid}/approval")]
    [Authorize(Roles = $"{Roles.HrManager},{Roles.Admin}")]
    public async Task<ActionResult<RequestDetailDto>> Decide(Guid id, DecisionDto dto, CancellationToken ct) =>
        Ok(await _requests.DecideApprovalAsync(id, dto, ct));

    // ---- comments, files, AI ------------------------------------------

    [HttpPost("{id:guid}/comments")]
    public async Task<ActionResult<CommentDto>> AddComment(Guid id, AddCommentDto dto, CancellationToken ct) =>
        StatusCode(201, await _requests.AddCommentAsync(id, dto, ct));

    [HttpPost("{id:guid}/attachments")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(10 * 1024 * 1024)]
    public async Task<ActionResult<AttachmentDto>> Upload(Guid id, IFormFile file, [FromForm] bool isOutput, CancellationToken ct) =>
        StatusCode(201, await _requests.UploadAttachmentAsync(id, ToUpload(file), isOutput, ct));

    /// <summary>Downloads always go through this authorised endpoint, never a public URL.</summary>
    [HttpGet("{id:guid}/attachments/{attachmentId:guid}")]
    public async Task<IActionResult> Download(Guid id, Guid attachmentId, CancellationToken ct)
    {
        var file = await _requests.DownloadAttachmentAsync(id, attachmentId, ct);
        return File(file.Content, file.ContentType, file.FileName);
    }

    [HttpPost("{id:guid}/ai/letter-draft")]
    [Authorize(Roles = $"{Roles.Assignee},{Roles.Admin}")]
    public async Task<ActionResult<AiDraftDto>> LetterDraft(Guid id, CancellationToken ct) =>
        Ok(await _requests.GenerateLetterDraftAsync(id, ct));

    private static FileUpload ToUpload(IFormFile f) =>
        new(f.FileName, f.ContentType, f.Length, f.OpenReadStream);
}
