using HelpDesk.Application.Common;
using Microsoft.AspNetCore.Diagnostics;

namespace HelpDesk.Api.Infrastructure;

public sealed class GlobalExceptionHandler : IExceptionHandler
{
    private readonly ILogger<GlobalExceptionHandler> _log;

    public GlobalExceptionHandler(ILogger<GlobalExceptionHandler> log) => _log = log;

    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken ct)
    {
        if (exception is OperationCanceledException && context.RequestAborted.IsCancellationRequested)
        {
            context.Response.StatusCode = 499;
            return true;
        }

        ApiError error;
        if (exception is AppException app)
        {
            var errors = (app as RequestValidationException)?.Errors;
            error = new ApiError(app.StatusCode, app.Code, app.Message, errors, context.TraceIdentifier);
            _log.LogInformation("Handled {Code} ({Status}) on {Path}", app.Code, app.StatusCode, context.Request.Path.Value);
        }
        else
        {
            // Never expose stack traces or internals to the client.
            _log.LogError(exception, "Unhandled error on {Path}", context.Request.Path.Value);
            error = new ApiError(500, "server_error", "Something went wrong on our side. Please try again.", null, context.TraceIdentifier);
        }

        context.Response.StatusCode = error.Status;
        await context.Response.WriteAsJsonAsync(error, ct);
        return true;
    }
}
