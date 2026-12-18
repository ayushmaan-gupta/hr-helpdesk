namespace HelpDesk.Application.Rules;

public static class AttachmentRules
{
    public static readonly string[] AllowedExtensions = [".pdf", ".png", ".jpg", ".jpeg", ".docx"];

    /// <summary>Returns an error message, or null when the file is acceptable. Checks size, extension and file signature.</summary>
    public static string? Validate(string fileName, long length, byte[] header, long maxBytes)
    {
        if (length <= 0) return $"'{fileName}' is empty.";

        if (length > maxBytes)
            return $"'{fileName}' is larger than {maxBytes / (1024 * 1024)} MB.";

        var ext = Path.GetExtension(fileName).ToLowerInvariant();
        if (!AllowedExtensions.Contains(ext))
            return $"'{fileName}' is not allowed. Use PDF, PNG, JPG or DOCX.";

        var matches = ext switch
        {
            ".pdf" => StartsWith(header, 0x25, 0x50, 0x44, 0x46),
            ".png" => StartsWith(header, 0x89, 0x50, 0x4E, 0x47),
            ".jpg" or ".jpeg" => StartsWith(header, 0xFF, 0xD8, 0xFF),
            ".docx" => StartsWith(header, 0x50, 0x4B, 0x03, 0x04),
            _ => false
        };

        return matches ? null : $"'{fileName}' does not look like a valid {ext.TrimStart('.').ToUpperInvariant()} file.";
    }

    public static string SafeFileName(string fileName)
    {
        var name = Path.GetFileName(fileName);
        foreach (var c in Path.GetInvalidFileNameChars()) name = name.Replace(c, '_');
        return name.Length > 200 ? name[^200..] : name;
    }

    private static bool StartsWith(byte[] header, params byte[] signature) =>
        header.Length >= signature.Length && header.Take(signature.Length).SequenceEqual(signature);
}
