using FluentValidation;
using HelpDesk.Application.Features.Requests.DTOs;

namespace HelpDesk.Application.Features.Requests.Validators;

public class CreateRequestRequestValidator
    : AbstractValidator<CreateRequestRequest>
{
    public CreateRequestRequestValidator()
    {
        RuleFor(x => x.Title)
            .NotEmpty()
            .WithMessage("Request title is required.")
            .MaximumLength(200)
            .WithMessage("Title cannot exceed 200 characters.");

        RuleFor(x => x.Description)
            .NotEmpty()
            .WithMessage("Request description is required.")
            .MaximumLength(5000)
            .WithMessage("Description cannot exceed 5000 characters.");

        RuleFor(x => x.SubCategoryId)
            .NotEmpty()
            .WithMessage("Please select a sub-category.");

        // Employment Letter validation
        RuleFor(x => x.LetterType)
            .NotEmpty()
            .MaximumLength(100)
            .When(x =>
                !string.IsNullOrWhiteSpace(x.LetterPurpose) ||
                !string.IsNullOrWhiteSpace(x.LetterAddressee));

        RuleFor(x => x.LetterPurpose)
            .NotEmpty()
            .MaximumLength(500)
            .When(x =>
                !string.IsNullOrWhiteSpace(x.LetterType) ||
                !string.IsNullOrWhiteSpace(x.LetterAddressee));

        RuleFor(x => x.LetterAddressee)
            .NotEmpty()
            .MaximumLength(200)
            .When(x =>
                !string.IsNullOrWhiteSpace(x.LetterType) ||
                !string.IsNullOrWhiteSpace(x.LetterPurpose));

        // Employee Record Update validation
        RuleFor(x => x.ChangedField)
            .NotEmpty()
            .MaximumLength(100)
            .When(x =>
                !string.IsNullOrWhiteSpace(x.OldValue) ||
                !string.IsNullOrWhiteSpace(x.NewValue));

        RuleFor(x => x.OldValue)
            .NotEmpty()
            .MaximumLength(1000)
            .When(x =>
                !string.IsNullOrWhiteSpace(x.ChangedField) ||
                !string.IsNullOrWhiteSpace(x.NewValue));

        RuleFor(x => x.NewValue)
            .NotEmpty()
            .MaximumLength(1000)
            .When(x =>
                !string.IsNullOrWhiteSpace(x.ChangedField) ||
                !string.IsNullOrWhiteSpace(x.OldValue));

        // Leave and Attendance Correction validation
        RuleFor(x => x.CorrectionDate)
            .NotNull()
            .WithMessage("Correction date is required.")
            .Must(date => date <= DateOnly.FromDateTime(DateTime.UtcNow))
            .When(x => x.CorrectionDate.HasValue)
            .WithMessage("Correction date cannot be in the future.");

        RuleFor(x => x.InternalSystemReference)
            .NotEmpty()
            .WithMessage("Internal-system reference is required.")
            .MaximumLength(100)
            .Matches(@"^[A-Za-z0-9][A-Za-z0-9/_-]{2,99}$")
            .WithMessage("Internal-system reference has an invalid format.")
            .When(x => !string.IsNullOrWhiteSpace(x.InternalSystemReference));
    }
}