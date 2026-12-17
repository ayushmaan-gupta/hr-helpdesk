namespace HelpDesk.Application.Features.Requests.DTOs;

public class AttachmentUpload
{
    public string FileName { get; set; } = string.Empty;

    public string StoragePath { get; set; } = string.Empty;

    public string ContentType { get; set; } = string.Empty;

    public long FileSizeInBytes { get; set; }
}