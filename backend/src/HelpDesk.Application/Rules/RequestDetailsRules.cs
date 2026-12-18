using System.Text.RegularExpressions;
using HelpDesk.Application.Common;
using HelpDesk.Domain.Enums;

namespace HelpDesk.Application.Rules;

/// <summary>Validates the sub-category specific fields. Keys that do not belong to the form are dropped.</summary>
public static partial class RequestDetailsRules
{
    private static readonly Dictionary<FormType, string[]> RequiredKeys = new()
    {
        [FormType.EmploymentLetter] = ["letterType", "purpose", "addressedTo"],
        [FormType.RecordUpdate] = ["field", "oldValue", "newValue"],
        [FormType.AttendanceCorrection] = ["date", "reference"],
        [FormType.Grievance] = [],
        [FormType.Generic] = []
    };

    private static readonly Dictionary<FormType, string[]> OptionalKeys = new()
    {
        [FormType.Grievance] = ["acknowledged"]
    };

    [GeneratedRegex(@"^[A-Za-z0-9][A-Za-z0-9\-_/]{3,39}$")]
    private static partial Regex ReferencePattern();

    public static Dictionary<string, string> Validate(FormType type, IDictionary<string, string>? raw, DateOnly today)
    {
        var input = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        if (raw is not null)
            foreach (var kv in raw) input[kv.Key] = (kv.Value ?? string.Empty).Trim();

        var required = RequiredKeys.GetValueOrDefault(type) ?? [];
        var optional = OptionalKeys.GetValueOrDefault(type) ?? [];
        var errors = new Dictionary<string, string[]>();
        var result = new Dictionary<string, string>();

        foreach (var key in required)
        {
            if (!input.TryGetValue(key, out var value) || value.Length == 0)
            {
                errors[$"details.{key}"] = [$"{Humanise(key)} is required."];
                continue;
            }

            if (value.Length > 500)
            {
                errors[$"details.{key}"] = [$"{Humanise(key)} can be up to 500 characters."];
                continue;
            }

            result[key] = value;
        }

        foreach (var key in optional)
            if (input.TryGetValue(key, out var v) && v.Length > 0 && v.Length <= 500) result[key] = v;

        if (type == FormType.AttendanceCorrection)
        {
            if (result.TryGetValue("date", out var d))
            {
                if (!DateOnly.TryParseExact(d, "yyyy-MM-dd", out var date))
                    errors["details.date"] = ["Enter the date as YYYY-MM-DD."];
                else if (date > today)
                    errors["details.date"] = ["The date cannot be in the future."];
            }

            if (result.TryGetValue("reference", out var rf) && !ReferencePattern().IsMatch(rf))
                errors["details.reference"] = ["Use the reference from the attendance system (4 to 40 letters, digits, - _ /)."];
        }

        if (errors.Count > 0) throw new RequestValidationException(errors);
        return result;
    }

    private static string Humanise(string key) => key switch
    {
        "letterType" => "Letter type",
        "addressedTo" => "Addressed to",
        "oldValue" => "Current value",
        "newValue" => "New value",
        "field" => "The field to change",
        "date" => "Date",
        "reference" => "Reference ID",
        _ => char.ToUpperInvariant(key[0]) + key[1..]
    };
}
