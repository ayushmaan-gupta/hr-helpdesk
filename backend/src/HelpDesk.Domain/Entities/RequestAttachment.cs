
using HelpDesk.Domain.Common;

namespace HelpDesk.Domain.Entities;

public class RequestAttachment : BaseEntity
{
    public Guid HelpDeskRequestId { get; private set; }

    public Guid UploadedById { get; private set; }

    public string FileName { get; private set; } = string.Empty;

    public string StoragePath { get; private set; } = string.Empty;

    public string ContentType { get; private set; } = string.Empty;

    public long FileSizeInBytes { get; private set; }

    private RequestAttachment()
    {
    }

    public RequestAttachment(
        Guid helpDeskRequestId,
        Guid uploadedById,
        string fileName,
        string storagePath,
        string contentType,
        long fileSizeInBytes)
    {
        HelpDeskRequestId = helpDeskRequestId;
        UploadedById = uploadedById;
        FileName = fileName;
        StoragePath = storagePath;
        ContentType = contentType;
        FileSizeInBytes = fileSizeInBytes;
    }
}
