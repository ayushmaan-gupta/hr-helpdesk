using System.Security.Claims;
using HelpDesk.Api.Services;
using HelpDesk.Application.Features.Requests.DTOs;
using HelpDesk.Application.Features.Requests.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace HelpDesk.Api.Controllers;

[ApiController]
[Route("api/requests")]
[Authorize]
public class RequestsController : ControllerBase
{
    private readonly IRequestService _requestService;
    private readonly LocalFileStorageService _fileStorage;

    public RequestsController(
        IRequestService requestService,
        LocalFileStorageService fileStorage)
    {
        _requestService = requestService;
        _fileStorage = fileStorage;
    }

    // CREATE REQUEST - Requester only
    [HttpPost]
    [Authorize(Roles = "Requester")]
    [Consumes("multipart/form-data")]
    public async Task<IActionResult> Create(
        [FromForm] CreateRequestRequest request,
        IFormFile? attachment,
        CancellationToken cancellationToken)
    {
        var userIdValue = User.FindFirstValue("sub");

        if (!Guid.TryParse(userIdValue, out var requesterId))
            return Unauthorized();

        string? savedPath = null;

        try
        {
            AttachmentUpload? attachmentUpload = null;

            if (attachment is not null)
            {
                var savedFile = await _fileStorage.SaveAsync(
                    attachment,
                    cancellationToken);

                savedPath = savedFile.StoragePath;

                attachmentUpload = new AttachmentUpload
                {
                    FileName = savedFile.FileName,
                    StoragePath = savedFile.StoragePath,
                    ContentType = attachment.ContentType,
                    FileSizeInBytes = attachment.Length
                };
            }

            var result = await _requestService.CreateAsync(
                request,
                requesterId,
                attachmentUpload,
                cancellationToken);

            return Created(
                $"/api/requests/{result.Id}",
                result);
        }
        catch (KeyNotFoundException ex)
        {
            if (savedPath is not null)
                _fileStorage.Delete(savedPath);

            return NotFound(new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            if (savedPath is not null)
                _fileStorage.Delete(savedPath);

            return BadRequest(new { message = ex.Message });
        }
        catch
        {
            if (savedPath is not null)
                _fileStorage.Delete(savedPath);

            throw;
        }
    }

    // GET MY REQUESTS - Requester only
    [HttpGet("mine")]
    [Authorize(Roles = "Requester")]
    public async Task<IActionResult> GetMyRequests(
        CancellationToken cancellationToken)
    {
        var userIdValue = User.FindFirstValue("sub");

        if (!Guid.TryParse(userIdValue, out var requesterId))
            return Unauthorized();

        var requests = await _requestService.GetMyRequestsAsync(
            requesterId,
            cancellationToken);

        return Ok(requests);
    }

    // GET REQUEST BY ID - Requester, assigned user, or Admin
    [HttpGet("{id:guid}")]
    [Authorize]
    public async Task<IActionResult> GetById(
        Guid id,
        CancellationToken cancellationToken)
    {
        var userIdValue = User.FindFirstValue("sub");

        if (!Guid.TryParse(userIdValue, out var userId))
            return Unauthorized();

        var isAdmin = User.IsInRole("Admin");

        var request = await _requestService.GetByIdAsync(
            id,
            userId,
            isAdmin,
            cancellationToken);

        if (request is null)
            return NotFound();

        return Ok(request);
    }
}