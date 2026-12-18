namespace HelpDesk.Api.Infrastructure;

/// <summary>The one error shape returned for every failure.</summary>
public sealed record ApiError(
    int Status,
    string Code,
    string Message,
    IReadOnlyDictionary<string, string[]>? Errors = null,
    string? TraceId = null);
