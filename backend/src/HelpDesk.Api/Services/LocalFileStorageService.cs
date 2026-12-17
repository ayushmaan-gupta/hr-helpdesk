using Microsoft.AspNetCore.Http;

namespace HelpDesk.Api.Services;

public class LocalFileStorageService
{
    private readonly string _storageRoot;

    private const long MaxFileSize = 5 * 1024 * 1024;

    private static readonly HashSet<string> AllowedExtensions =
    [
        ".pdf",
        ".png",
        ".jpg",
        ".jpeg",
        ".docx"
    ];

    public LocalFileStorageService(IWebHostEnvironment environment)
    {
        _storageRoot = Path.Combine(
            environment.ContentRootPath,
            "App_Data",
            "Uploads");

        Directory.CreateDirectory(_storageRoot);
    }

    public async Task<(string StoragePath, string FileName)> SaveAsync(
        IFormFile file,
        CancellationToken cancellationToken = default)
    {
        if (file.Length <= 0 || file.Length > MaxFileSize)
            throw new InvalidOperationException(
                "File must be between 1 byte and 5 MB.");

        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();

        if (!AllowedExtensions.Contains(extension))
            throw new InvalidOperationException("Unsupported file type.");

        var allowedContentTypes = new Dictionary<string, string[]>
        {
            [".pdf"] = ["application/pdf"],
            [".png"] = ["image/png"],
            [".jpg"] = ["image/jpeg"],
            [".jpeg"] = ["image/jpeg"],
            [".docx"] = [
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            ]
        };

        if (!allowedContentTypes[extension].Contains(
            file.ContentType,
            StringComparer.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException(
                "File extension and content type do not match.");
        }

        var storedFileName = $"{Guid.NewGuid():N}{extension}";
        var fullPath = Path.Combine(_storageRoot, storedFileName);

        await using (var stream = new FileStream(
            fullPath,
            FileMode.CreateNew,
            FileAccess.Write,
            FileShare.None))
        {
            await file.CopyToAsync(stream, cancellationToken);
        }

        return (
            Path.Combine("App_Data", "Uploads", storedFileName),
            Path.GetFileName(file.FileName)
        );
    }

    public void Delete(string storagePath)
    {
        var fileName = Path.GetFileName(storagePath);
        var fullPath = Path.Combine(_storageRoot, fileName);

        if (File.Exists(fullPath))
            File.Delete(fullPath);
    }
}