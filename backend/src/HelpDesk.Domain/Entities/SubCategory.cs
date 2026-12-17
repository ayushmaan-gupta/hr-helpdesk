using HelpDesk.Domain.Common;
using HelpDesk.Domain.Enums;

namespace HelpDesk.Domain.Entities;

public class SubCategory : BaseEntity
{
    public Guid CategoryId { get; private set; }

    public Category Category { get; private set; } = null!;

    public string Name { get; private set; } = string.Empty;

    public string Description { get; private set; } = string.Empty;

    public Priority DefaultPriority { get; private set; }

    public bool RequiresApproval { get; private set; }

    public bool IsConfidential { get; private set; }

    public bool RequiresAttachment { get; private set; }

    public int SlaWorkingDays { get; private set; }

    public bool IsActive { get; private set; } = true;

    private SubCategory()
    {
    }

    public SubCategory(
        Guid categoryId,
        string name,
        string description,
        Priority defaultPriority,
        int slaWorkingDays,
        bool requiresApproval = false,
        bool isConfidential = false,
        bool requiresAttachment = false)
    {
        CategoryId = categoryId;
        Name = name;
        Description = description;
        DefaultPriority = defaultPriority;
        SlaWorkingDays = slaWorkingDays;
        RequiresApproval = requiresApproval;
        IsConfidential = isConfidential;
        RequiresAttachment = requiresAttachment;
    }
    public void UpdateDetails(
    string name,
    string description,
    Priority defaultPriority,
    int slaWorkingDays,
    bool requiresApproval,
    bool isConfidential,
    bool requiresAttachment)
{
    Name = name;
    Description = description;
    DefaultPriority = defaultPriority;
    SlaWorkingDays = slaWorkingDays;
    RequiresApproval = requiresApproval;
    IsConfidential = isConfidential;
    RequiresAttachment = requiresAttachment;

    UpdateTimestamp();
}

    public void Deactivate()
    {
        IsActive = false;
        UpdateTimestamp();
    }

    public void Activate()
    {
        IsActive = true;
        UpdateTimestamp();
    }
}