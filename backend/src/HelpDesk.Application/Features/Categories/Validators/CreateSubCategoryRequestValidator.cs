using FluentValidation;
using HelpDesk.Application.Features.Categories.DTOs;

namespace HelpDesk.Application.Features.Categories.Validators;

public class CreateSubCategoryRequestValidator
    : AbstractValidator<CreateSubCategoryRequest>
{
    public CreateSubCategoryRequestValidator()
    {
        RuleFor(x => x.CategoryId)
            .NotEmpty();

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