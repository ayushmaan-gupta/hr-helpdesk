using Microsoft.Extensions.Configuration;

namespace HelpDesk.Infrastructure.Settings;

public sealed class SmtpSettings
{
    public string Host { get; init; } = string.Empty;
    public int Port { get; init; } = 25;
    public string From { get; init; } = "helpdesk@hr.local";
    public string? User { get; init; }
    public string? Password { get; init; }
    public bool UseSsl { get; init; }
    public bool Enabled => !string.IsNullOrWhiteSpace(Host);
}

public sealed class AiSettings
{
    public string? ApiKey { get; init; }
    public string Model { get; init; } = "claude-haiku-5-5";
    public string Endpoint { get; init; } = "https://api.anthropic.com/v1/messages";
    public int TimeoutSeconds { get; init; } = 9;
    public bool Enabled => !string.IsNullOrWhiteSpace(ApiKey);
}

/// <summary>Plain settings object built from configuration (environment variables in Docker: App__BaseUrl, Smtp__Host ...).</summary>
public sealed class AppSettings
{
    public string BaseUrl { get; init; } = "http://localhost:4200";
    public string StorageRoot { get; init; } = Path.Combine(AppContext.BaseDirectory, "storage");
    public long MaxUploadBytes { get; init; } = 5 * 1024 * 1024;
    public IReadOnlyList<DateOnly> Holidays { get; init; } = [];
    public SmtpSettings Smtp { get; init; } = new();
    public AiSettings Ai { get; init; } = new();
    public string SeedPassword { get; init; } = "Welcome@123";
    public bool SeedDemoData { get; init; }

    public static AppSettings From(IConfiguration c)
    {
        static int Int(string? v, int d) => int.TryParse(v, out var n) ? n : d;
        static bool Bool(string? v) => bool.TryParse(v, out var b) && b;

        var holidays = new List<DateOnly>();
        foreach (var raw in (c["Sla:Holidays"] ?? string.Empty).Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            if (DateOnly.TryParse(raw, out var d)) holidays.Add(d);
        }

        var storage = c["Storage:Root"];
        var maxMb = Int(c["Storage:MaxUploadMb"], 5);

        return new AppSettings
        {
            BaseUrl = (c["App:BaseUrl"] ?? "http://localhost:4200").TrimEnd('/'),
            StorageRoot = string.IsNullOrWhiteSpace(storage) ? Path.Combine(AppContext.BaseDirectory, "storage") : storage,
            MaxUploadBytes = maxMb * 1024L * 1024L,
            Holidays = holidays,
            SeedPassword = c["Seed:Password"] ?? "Welcome@123",
            SeedDemoData = Bool(c["Seed:DemoData"]),
            Smtp = new SmtpSettings
            {
                Host = c["Smtp:Host"] ?? string.Empty,
                Port = Int(c["Smtp:Port"], 25),
                From = c["Smtp:From"] ?? "helpdesk@hr.local",
                User = c["Smtp:User"],
                Password = c["Smtp:Password"],
                UseSsl = Bool(c["Smtp:UseSsl"])
            },
            Ai = new AiSettings
            {
                ApiKey = c["Ai:ApiKey"],
                Model = c["Ai:Model"] ?? "claude-haiku-5-5",
                Endpoint = c["Ai:Endpoint"] ?? "https://api.anthropic.com/v1/messages",
                TimeoutSeconds = Int(c["Ai:TimeoutSeconds"], 9)
            }
        };
    }
}
