using HelpDesk.Application.Common;
using HelpDesk.Application.Rules;
using HelpDesk.Domain.Enums;

namespace HelpDesk.Tests;

public class PriorityRulesTests
{
    [Fact]
    public void Default_comes_from_the_sub_category()
    {
        Assert.Equal(Priority.Medium, PriorityRules.ResolveInitial(Priority.Medium, null, false, FormType.Generic));
    }

    [Fact]
    public void Grievance_is_at_least_high_even_if_default_is_low()
    {
        Assert.Equal(Priority.High, PriorityRules.ResolveInitial(Priority.Low, null, true, FormType.Grievance));
    }

    [Fact]
    public void Requester_cannot_lower_below_the_baseline()
    {
        var ex = Assert.Throws<RequestValidationException>(
            () => PriorityRules.ResolveInitial(Priority.Medium, Priority.Low, false, FormType.Generic));
        Assert.Contains("priority", ex.Errors.Keys);
    }

    [Fact]
    public void Requester_may_raise_priority()
    {
        Assert.Equal(Priority.High, PriorityRules.ResolveInitial(Priority.Medium, Priority.High, false, FormType.Generic));
    }

    [Fact]
    public void Change_needs_a_reason()
    {
        Assert.Throws<RequestValidationException>(
            () => PriorityRules.ValidateChange(Priority.Medium, Priority.High, " ", false, FormType.Generic));
    }

    [Fact]
    public void Grievance_cannot_be_lowered_below_high()
    {
        Assert.Throws<RequestValidationException>(
            () => PriorityRules.ValidateChange(Priority.High, Priority.Medium, "less urgent", true, FormType.Grievance));
    }

    [Fact]
    public void Grievance_can_be_raised_to_critical()
    {
        PriorityRules.ValidateChange(Priority.High, Priority.Critical, "escalated", true, FormType.Grievance);
    }

    [Fact]
    public void Invalid_priority_value_is_rejected()
    {
        Assert.Throws<RequestValidationException>(
            () => PriorityRules.ValidateChange(Priority.High, (Priority)99, "x", false, FormType.Generic));
    }
}
