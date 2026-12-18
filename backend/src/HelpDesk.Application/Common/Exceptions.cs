namespace HelpDesk.Application.Common;

/// <summary>Base type for errors that map directly to an HTTP status code.</summary>
public abstract class AppException : Exception
{
    public int StatusCode { get; }
    public string Code { get; }

    protected AppException(int statusCode, string code, string message) : base(message)
    {
        StatusCode = statusCode;
        Code = code;
    }
}

/// <summary>404. Also used when a user must not learn that a request exists (documented in README).</summary>
public sealed class NotFoundException : AppException
{
    public NotFoundException(string message = "The requested item was not found.")
        : base(404, "not_found", message) { }
}

public sealed class ForbiddenException : AppException
{
    public ForbiddenException(string message = "You do not have permission to do that.")
        : base(403, "forbidden", message) { }
}

/// <summary>409. Invalid workflow transitions and state conflicts.</summary>
public sealed class ConflictException : AppException
{
    public ConflictException(string message) : base(409, "conflict", message) { }
}

public sealed class UnauthorizedAppException : AppException
{
    public UnauthorizedAppException(string message = "Invalid email or password.")
        : base(401, "unauthorized", message) { }
}

/// <summary>400 with field level messages.</summary>
public sealed class RequestValidationException : AppException
{
    public IReadOnlyDictionary<string, string[]> Errors { get; }

    public RequestValidationException(string field, string message)
        : base(400, "validation_failed", message)
    {
        Errors = new Dictionary<string, string[]> { [field] = [message] };
    }

    public RequestValidationException(IReadOnlyDictionary<string, string[]> errors)
        : base(400, "validation_failed", "One or more fields are invalid.")
    {
        Errors = errors;
    }
}
