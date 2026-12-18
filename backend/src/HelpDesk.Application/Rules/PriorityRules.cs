using HelpDesk.Application.Common;
using HelpDesk.Domain.Enums;

namespace HelpDesk.Application.Rules;

/// <summary>Priority is mandatory. Lower enum value = more urgent (Critical = 1 ... Low = 4).</summary>
public static class PriorityRules
{
    /// <summary>The least urgent priority a request may have, or null when the category has no mandatory rule.</summary>
    public static Priority? MandatoryFloor(bool isConfidential, FormType formType) =>
        isConfidential || formType == FormType.Grievance ? Priority.High : null;

    public static bool IsValid(Priority p) => Enum.IsDefined(p);

    /// <summary>
    /// Priority for a new request. Starts from the sub-category default and the mandatory floor.
    /// A requester may raise it but never lower it below that baseline.
    /// </summary>
    public static Priority ResolveInitial(Priority subCategoryDefault, Priority? requested, bool isConfidential, FormType formType)
    {
        if (!IsValid(subCategoryDefault))
            throw new RequestValidationException("priority", "The sub-category has no valid default priority.");

        var baseline = subCategoryDefault;
        var floor = MandatoryFloor(isConfidential, formType);
        if (floor.HasValue && baseline > floor.Value) baseline = floor.Value;

        if (requested is null) return baseline;

        if (!IsValid(requested.Value))
            throw new RequestValidationException("priority", "Priority must be Critical, High, Medium or Low.");

        if (requested.Value > baseline)
            throw new RequestValidationException("priority", $"Priority cannot be lower than {baseline} for this type of request.");

        return requested.Value;
    }

    /// <summary>Validates a priority change by Assignee/Admin. Protected categories cannot go below the floor.</summary>
    public static void ValidateChange(Priority current, Priority requested, string? reason, bool isConfidential, FormType formType)
    {
        if (!IsValid(requested))
            throw new RequestValidationException("priority", "Priority must be Critical, High, Medium or Low.");

        if (string.IsNullOrWhiteSpace(reason))
            throw new RequestValidationException("reason", "A reason is required to change the priority.");

        if (requested == current)
            throw new RequestValidationException("priority", "The request already has this priority.");

        var floor = MandatoryFloor(isConfidential, formType);
        if (floor.HasValue && requested > floor.Value)
            throw new RequestValidationException("priority", $"This type of request cannot be lower than {floor.Value}.");
    }
}
