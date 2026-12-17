using HelpDesk.Domain.Enums;

namespace HelpDesk.Application.Features.Requests.DTOs;

public class RequestResponse
{
    public Guid Id { get; set; }

    public string ReferenceNumber { get; set; } = string.Empty;

    public string Title { get; set; } = string.Empty;

    public string Description { get; set; } = string.Empty;

    public Guid SubCategoryId { get; set; }

    public string SubCategoryName { get; set; } = string.Empty;

    public RequestStatus Status { get; set; }

    public Priority Priority { get; set; }

    public DateTimeOffset CreatedAtUtc { get; set; }

    public DateTimeOffset? DueAtUtc { get; set; }

    public bool IsConfidential { get; set; }
}