namespace HelpDesk.Domain.Entities;

/// <summary>Maps an HR assignee to a sub-category they can handle (many-to-many).</summary>
public class AssigneeSubCategory
{
    public Guid UserId { get; private set; }
    public Guid SubCategoryId { get; private set; }

    private AssigneeSubCategory() { }

    public AssigneeSubCategory(Guid userId, Guid subCategoryId)
    {
        UserId = userId;
        SubCategoryId = subCategoryId;
    }
}
