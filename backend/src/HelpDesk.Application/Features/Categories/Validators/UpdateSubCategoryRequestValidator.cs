using FluentValidation;
using HelpDesk.Application.Features.Categories.DTOs;

namespace HelpDesk.Application.Features.Categories.Validators;

public class UpdateSubCategoryRequestValidator
    : AbstractValidator<UpdateSubCategoryRequest>
{
    public UpdateSubCategoryRequestValidator()
    {
        RuleFor(x => x.Name)
            .NotEmpty()
            .MaximumLength(100);

        RuleFor(x => x.Description)
            .MaximumLength(500);

        RuleFor(x => x.DefaultPriority)
            .IsInEnum();

        RuleFor(x => x.SlaWorkingDays)
            .GreaterThan(0);
    }
}