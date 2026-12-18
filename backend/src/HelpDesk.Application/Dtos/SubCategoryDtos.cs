using HelpDesk.Domain.Enums;

namespace HelpDesk.Application.Dtos;

public sealed record SubCategoryDto(
    Guid Id,
    Guid CategoryId,
    string CategoryName,
    string Name,
    string Description,
    Priority DefaultPriority,
    bool RequiresApproval,
    bool IsConfidential,
    bool RequiresAttachment,
    int SlaWorkingDays,
    FormType FormType,
    bool IsActive);

public sealed record SaveSubCategoryDto(
    string Name,
    string Description,
    Priority DefaultPriority,
    bool RequiresApproval,
    bool IsConfidential,
    bool RequiresAttachment,
    int SlaWorkingDays,
    FormType FormType);
