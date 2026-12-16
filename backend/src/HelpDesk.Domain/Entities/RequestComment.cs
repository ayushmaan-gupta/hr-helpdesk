
using HelpDesk.Domain.Common;

namespace HelpDesk.Domain.Entities;

public class RequestComment : BaseEntity
{
    public Guid HelpDeskRequestId { get; private set; }

    public Guid AuthorId { get; private set; }

    public string Content { get; private set; } = string.Empty;

    public bool IsInternal { get; private set; }

    private RequestComment()
    {
    }

    public RequestComment(
        Guid helpDeskRequestId,
        Guid authorId,
        string content,
        bool isInternal = false)
    {
        HelpDeskRequestId = helpDeskRequestId;
        AuthorId = authorId;
        Content = content;
        IsInternal = isInternal;
    }

    public void UpdateContent(string content)
    {
        Content = content;
        UpdateTimestamp();
    }
}
