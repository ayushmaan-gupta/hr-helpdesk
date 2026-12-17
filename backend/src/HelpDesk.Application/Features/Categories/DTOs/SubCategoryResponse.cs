using HelpDesk.Domain.Enums;

namespace HelpDesk.Application.Features.Categories.DTOs;

public class SubCategoryResponse
{
    public Guid Id { get; set; }
    public Guid CategoryId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public Priority DefaultPriority { get; set; }
    public bool RequiresApproval { get; set; }
    public bool IsConfidential { get; set; }
    public bool RequiresAttachment { get; set; }
    public int SlaWorkingDays { get; set; }
    public bool IsActive { get; set; }
}