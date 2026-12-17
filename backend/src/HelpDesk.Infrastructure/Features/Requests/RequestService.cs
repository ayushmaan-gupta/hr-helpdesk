using HelpDesk.Application.Features.Requests.DTOs;
using HelpDesk.Application.Features.Requests.Interfaces;
using HelpDesk.Domain.Entities;
using HelpDesk.Domain.Enums;
using HelpDesk.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace HelpDesk.Infrastructure.Features.Requests;

public class RequestService : IRequestService
{
    private readonly HelpDeskDbContext _dbContext;

    public RequestService(HelpDeskDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    // CREATE REQUEST
    public async Task<RequestResponse> CreateAsync(
        CreateRequestRequest request,
        Guid requesterId,
        AttachmentUpload? attachment,
        CancellationToken cancellationToken = default)
    {
        if (requesterId == Guid.Empty)
            throw new InvalidOperationException("Invalid requester.");

        var subCategory = await _dbContext.SubCategories
            .FirstOrDefaultAsync(
                x => x.Id == request.SubCategoryId && x.IsActive,
                cancellationToken);

        if (subCategory is null)
            throw new KeyNotFoundException(
                "The selected sub-category does not exist or is inactive.");

        ValidateCategorySpecificFields(
            request,
            subCategory,
            attachment is not null);

        // Priority is controlled by the sub-category.
        var priority = subCategory.DefaultPriority;

        // Confidential requests must be High or Critical.
        if (subCategory.IsConfidential && priority > Priority.High)
        {
            priority = Priority.High;
        }

        var isEmploymentLetter = subCategory.RequiresApproval;

        var referenceNumber = GenerateReferenceNumber();

        var entity = new HelpDeskRequest(
            referenceNumber: referenceNumber,
            title: request.Title.Trim(),
            description: request.Description.Trim(),
            requesterId: requesterId,
            subCategoryId: subCategory.Id,
            priority: priority,
            isConfidential: subCategory.IsConfidential,
            requiresApproval: isEmploymentLetter,
            letterType: request.LetterType?.Trim(),
            letterPurpose: request.LetterPurpose?.Trim(),
            letterAddressee: request.LetterAddressee?.Trim(),
            changedField: request.ChangedField?.Trim(),
            oldValue: request.OldValue?.Trim(),
            newValue: request.NewValue?.Trim(),
            correctionDate: request.CorrectionDate,
            internalSystemReference:
                request.InternalSystemReference?.Trim()
        );

        entity.SetDueDate(
            CalculateWorkingDayDeadline(
                DateTimeOffset.UtcNow,
                subCategory.SlaWorkingDays));

        await using var transaction =
            await _dbContext.Database.BeginTransactionAsync(
                cancellationToken);

        _dbContext.HelpDeskRequests.Add(entity);

        // Save attachment metadata.
        if (attachment is not null)
        {
            var requestAttachment = new RequestAttachment(
                entity.Id,
                requesterId,
                attachment.FileName,
                attachment.StoragePath,
                attachment.ContentType,
                attachment.FileSizeInBytes);

            _dbContext.RequestAttachments.Add(requestAttachment);
        }

        // Employment Letters require HR Manager approval.
        if (isEmploymentLetter)
        {
            var approval = new RequestApproval(
                entity.Id,
                requesterId);

            _dbContext.RequestApprovals.Add(approval);
        }

        await _dbContext.SaveChangesAsync(cancellationToken);

        await transaction.CommitAsync(cancellationToken);

        return Map(entity, subCategory);
    }

    // GET ALL REQUESTS BELONGING TO REQUESTER
    public async Task<IReadOnlyList<RequestResponse>> GetMyRequestsAsync(
        Guid requesterId,
        CancellationToken cancellationToken = default)
    {
        var requests = await _dbContext.HelpDeskRequests
            .Include(x => x.SubCategory)
            .Where(x => x.RequesterId == requesterId)
            .OrderByDescending(x => x.CreatedAtUtc)
            .ToListAsync(cancellationToken);

        return requests
            .Select(x => Map(x, x.SubCategory))
            .ToList();
    }

    // GET REQUEST BY ID WITH ACCESS CONTROL
    public async Task<RequestResponse?> GetByIdAsync(
        Guid requestId,
        Guid userId,
        bool isAdmin,
        CancellationToken cancellationToken = default)
    {
        var request = await _dbContext.HelpDeskRequests
            .Include(x => x.SubCategory)
            .FirstOrDefaultAsync(
                x => x.Id == requestId,
                cancellationToken);

        if (request is null)
            return null;

        // Only requester, assigned agent, or Admin can access.
        if (!isAdmin &&
            request.RequesterId != userId &&
            request.AssigneeId != userId)
        {
            return null;
        }

        return Map(request, request.SubCategory);
    }

    // CATEGORY-SPECIFIC VALIDATION
    private static void ValidateCategorySpecificFields(
        CreateRequestRequest request,
        SubCategory subCategory,
        bool hasSupportingAttachment)
    {
        var name = subCategory.Name.Trim();

        if (name.Equals(
            "Employment Letters",
            StringComparison.OrdinalIgnoreCase))
        {
            if (string.IsNullOrWhiteSpace(request.LetterType) ||
                string.IsNullOrWhiteSpace(request.LetterPurpose) ||
                string.IsNullOrWhiteSpace(request.LetterAddressee))
            {
                throw new InvalidOperationException(
                    "Letter type, purpose and addressee are required.");
            }
        }

        if (name.Equals(
            "Employee Records Update",
            StringComparison.OrdinalIgnoreCase))
        {
            if (string.IsNullOrWhiteSpace(request.ChangedField) ||
                string.IsNullOrWhiteSpace(request.OldValue) ||
                string.IsNullOrWhiteSpace(request.NewValue))
            {
                throw new InvalidOperationException(
                    "Changed field, old value and new value are required.");
            }
        }

        if (name.Equals(
            "Leave & Attendance Corrections",
            StringComparison.OrdinalIgnoreCase))
        {
            if (!request.CorrectionDate.HasValue)
            {
                throw new InvalidOperationException(
                    "Correction date is required.");
            }

            if (request.CorrectionDate.Value >
                DateOnly.FromDateTime(DateTime.UtcNow))
            {
                throw new InvalidOperationException(
                    "Correction date cannot be in the future.");
            }

            if (string.IsNullOrWhiteSpace(
                request.InternalSystemReference))
            {
                throw new InvalidOperationException(
                    "Internal-system reference is required.");
            }
        }

        if (subCategory.RequiresAttachment && !hasSupportingAttachment)
        {
            throw new InvalidOperationException(
                "A supporting document attachment is required.");
        }

        if (subCategory.IsConfidential &&
            !request.ConfidentialityAcknowledged)
        {
            throw new InvalidOperationException(
                "You must acknowledge the confidentiality notice.");
        }
    }

    // REFERENCE NUMBER GENERATION
    private static string GenerateReferenceNumber()
    {
        var uniquePart = Guid.NewGuid()
            .ToString("N")[..12]
            .ToUpperInvariant();

        return $"HR-{DateTime.UtcNow.Year}-{uniquePart}";
    }

    // SLA WORKING DAY CALCULATION
    private static DateTimeOffset CalculateWorkingDayDeadline(
        DateTimeOffset startDate,
        int workingDays)
    {
        var deadline = startDate;

        var daysAdded = 0;

        while (daysAdded < workingDays)
        {
            deadline = deadline.AddDays(1);

            if (deadline.DayOfWeek is not DayOfWeek.Saturday
                and not DayOfWeek.Sunday)
            {
                daysAdded++;
            }
        }

        return deadline;
    }

    // ENTITY TO RESPONSE DTO MAPPING
    private static RequestResponse Map(
        HelpDeskRequest entity,
        SubCategory subCategory)
    {
        return new RequestResponse
        {
            Id = entity.Id,
            ReferenceNumber = entity.ReferenceNumber,
            Title = entity.Title,
            Description = entity.Description,
            SubCategoryId = entity.SubCategoryId,
            SubCategoryName = subCategory.Name,
            Status = entity.Status,
            Priority = entity.Priority,
            CreatedAtUtc = entity.CreatedAtUtc,
            DueAtUtc = entity.DueAtUtc,
            IsConfidential = entity.IsConfidential
        };
    }
}