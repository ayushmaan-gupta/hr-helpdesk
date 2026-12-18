using FluentValidation;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace HelpDesk.Api.Infrastructure;

/// <summary>Runs the FluentValidation validator for every DTO argument and returns the standard error shape.</summary>
public sealed class ValidationFilter : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var errors = new Dictionary<string, List<string>>();

        foreach (var (key, state) in context.ModelState)
        {
            foreach (var e in state.Errors)
                Add(errors, key, string.IsNullOrWhiteSpace(e.ErrorMessage) ? "Invalid value." : e.ErrorMessage);
        }

        foreach (var arg in context.ActionArguments.Values)
        {
            if (arg is null) continue;
            var validatorType = typeof(IValidator<>).MakeGenericType(arg.GetType());
            if (context.HttpContext.RequestServices.GetService(validatorType) is not IValidator validator) continue;

            var result = await validator.ValidateAsync(new ValidationContext<object>(arg), context.HttpContext.RequestAborted);
            foreach (var f in result.Errors) Add(errors, f.PropertyName, f.ErrorMessage);
        }

        if (errors.Count > 0)
        {
            var body = new ApiError(
                400, "validation_failed", "Please fix the highlighted fields.",
                errors.ToDictionary(k => k.Key, v => v.Value.Distinct().ToArray()),
                context.HttpContext.TraceIdentifier);
            context.Result = new ObjectResult(body) { StatusCode = 400 };
            return;
        }

        await next();
    }

    private static void Add(Dictionary<string, List<string>> errors, string key, string message)
    {
        var name = string.IsNullOrEmpty(key) || key == "$" ? "request" : CamelCase(key.TrimStart('$', '.'));
        if (!errors.TryGetValue(name, out var list)) errors[name] = list = [];
        list.Add(message);
    }

    private static string CamelCase(string path) =>
        string.Join('.', path.Split('.').Select(s => s.Length == 0 ? s : char.ToLowerInvariant(s[0]) + s[1..]));
}
