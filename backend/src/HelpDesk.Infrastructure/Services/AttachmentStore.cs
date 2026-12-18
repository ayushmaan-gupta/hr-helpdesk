using HelpDesk.Application.Common;
using HelpDesk.Application.Interfaces;
using HelpDesk.Application.Rules;
using HelpDesk.Infrastructure.Settings;

namespace HelpDesk.Infrastructure.Services;

public sealed record StoredFile(string StoredName, long Length, string SafeName);

/// <summary>Validates uploads and keeps them outside the web root under random names.</summary>
public sealed class AttachmentStore
{
    private readonly AppSettings _settings;

    public AttachmentStore(AppSettings settings) => _settings = settings;

    public async Task<StoredFile> SaveAsync(FileUpload file, CancellationToken ct, bool pdfOnly = false)
    {
        var safeName = AttachmentRules.SafeFileName(file.FileName);

        byte[] header;
        await using (var probe = file.OpenReadStream())
        {
            header = new byte[8];
            var read = await probe.ReadAtLeastAsync(header, header.Length, throwOnEndOfStream: false, ct);
            if (read < header.Length) Array.Resize(ref header, read);
        }

        var error = AttachmentRules.Validate(safeName, file.Length, header, _settings.MaxUploadBytes);
        if (error is not null) throw new RequestValidationException("attachments", error);

        if (pdfOnly && !safeName.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase))
            throw new RequestValidationException("attachments", "The finished document must be a PDF.");

        Directory.CreateDirectory(_settings.StorageRoot);
        var storedName = Guid.NewGuid().ToString("N") + ".bin";
        var path = Path.Combine(_settings.StorageRoot, storedName);

        await using (var input = file.OpenReadStream())
        await using (var output = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None))
        {
            await input.CopyToAsync(output, ct);
        }

        return new StoredFile(storedName, file.Length, safeName);
    }

    public void Delete(string storedName)
    {
        try
        {
            var path = PathFor(storedName);
            if (File.Exists(path)) File.Delete(path);
        }
        catch (IOException) { /* best effort clean-up */ }
    }

    public Stream Open(string storedName)
    {
        var path = PathFor(storedName);
        if (!File.Exists(path)) throw new NotFoundException("The file is no longer available.");
        return new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
    }

    private string PathFor(string storedName) =>
        Path.Combine(_settings.StorageRoot, Path.GetFileName(storedName));
}
