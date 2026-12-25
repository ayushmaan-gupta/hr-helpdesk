using FluentValidation;
using HelpDesk.Application.Common;
using HelpDesk.Application.Dtos;

namespace HelpDesk.Application.Validators;

public sealed class LoginRequestValidator : AbstractValidator<LoginRequest>
{
    public LoginRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().WithMessage("Enter your email address.")
            .EmailAddress().WithMessage("Enter a valid email address.");
        RuleFor(x => x.Password).NotEmpty().WithMessage("Enter your password.");
    }
}

public sealed class PasswordResetRequestValidator : AbstractValidator<PasswordResetRequest>
{
    public PasswordResetRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().WithMessage("Enter your work email.")
            .EmailAddress().WithMessage("Enter a valid email address.");
    }
}

public sealed class CompletePasswordResetRequestValidator : AbstractValidator<CompletePasswordResetRequest>
{
    public CompletePasswordResetRequestValidator()
    {
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(200);
        RuleFor(x => x.Token).NotEmpty();
        RuleFor(x => x.NewPassword).NotEmpty().MinimumLength(8)
            .Matches("[A-Z]").WithMessage("Password needs an uppercase letter.")
            .Matches("[a-z]").WithMessage("Password needs a lowercase letter.")
            .Matches("[0-9]").WithMessage("Password needs a digit.")
            .Matches("[^a-zA-Z0-9]").WithMessage("Password needs a symbol.");
    }
}

public sealed class CreateRequestDtoValidator : AbstractValidator<CreateRequestDto>
{
    public CreateRequestDtoValidator()
    {
        RuleFor(x => x.SubCategoryId).NotEmpty().WithMessage("Choose what your request is about.");
        RuleFor(x => x.Title).NotEmpty().WithMessage("Give your request a title.")
            .MinimumLength(5).WithMessage("The title needs at least 5 characters.")
            .MaximumLength(200).WithMessage("The title can be up to 200 characters.");
        RuleFor(x => x.Description).NotEmpty().WithMessage("Describe what you need.")
            .MinimumLength(10).WithMessage("The description needs at least 10 characters.")
            .MaximumLength(5000).WithMessage("The description can be up to 5000 characters.");
        RuleFor(x => x.Priority).IsInEnum().When(x => x.Priority.HasValue)
            .WithMessage("Priority must be Critical, High, Medium or Low.");
    }
}

public sealed class ChangeStatusDtoValidator : AbstractValidator<ChangeStatusDto>
{
    public ChangeStatusDtoValidator()
    {
        RuleFor(x => x.Status).IsInEnum().WithMessage("Choose a valid status.");
        RuleFor(x => x.Reason).MaximumLength(1000);
        RuleFor(x => x.Reason).NotEmpty().When(x => x.Status == HelpDesk.Domain.Enums.RequestStatus.Blocked)
            .WithMessage("Tell the requester what is blocking the request.");
    }
}

public sealed class ReopenDtoValidator : AbstractValidator<ReopenDto>
{
    public ReopenDtoValidator()
    {
        RuleFor(x => x.Reason).NotEmpty().WithMessage("Say what still needs to be fixed.")
            .MinimumLength(5).WithMessage("Add a little more detail (5 characters minimum).")
            .MaximumLength(1000);
    }
}

public sealed class ChangePriorityDtoValidator : AbstractValidator<ChangePriorityDto>
{
    public ChangePriorityDtoValidator()
    {
        RuleFor(x => x.Priority).IsInEnum().WithMessage("Priority must be Critical, High, Medium or Low.");
        RuleFor(x => x.Reason).NotEmpty().WithMessage("A reason is required to change the priority.")
            .MaximumLength(1000);
    }
}

public sealed class AssignDtoValidator : AbstractValidator<AssignDto>
{
    public AssignDtoValidator()
    {
        RuleFor(x => x.AssigneeId).NotEmpty().WithMessage("Choose an assignee.");
        RuleFor(x => x.Reason).MaximumLength(1000);
    }
}

public sealed class DecisionDtoValidator : AbstractValidator<DecisionDto>
{
    public DecisionDtoValidator()
    {
        RuleFor(x => x.Reason).NotEmpty().When(x => !x.Approve)
            .WithMessage("A reason is required when rejecting a request.");
        RuleFor(x => x.Reason).MaximumLength(1000);
    }
}

public sealed class AddCommentDtoValidator : AbstractValidator<AddCommentDto>
{
    public AddCommentDtoValidator()
    {
        RuleFor(x => x.Content).NotEmpty().WithMessage("Write a message first.")
            .MaximumLength(3000).WithMessage("Messages can be up to 3000 characters.");
    }
}

public sealed class CreateUserDtoValidator : AbstractValidator<CreateUserDto>
{
    public CreateUserDtoValidator()
    {
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(120);
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(200);
        RuleFor(x => x.Password).NotEmpty().MinimumLength(8)
            .Matches("[A-Z]").WithMessage("Password needs an uppercase letter.")
            .Matches("[a-z]").WithMessage("Password needs a lowercase letter.")
            .Matches("[0-9]").WithMessage("Password needs a digit.")
            .Matches("[^a-zA-Z0-9]").WithMessage("Password needs a symbol.");
        RuleFor(x => x.Role).Must(Roles.IsValid).WithMessage("Choose a valid role.");
    }
}

public sealed class UpdateUserDtoValidator : AbstractValidator<UpdateUserDto>
{
    public UpdateUserDtoValidator()
    {
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(120);
        RuleFor(x => x.Role).Must(Roles.IsValid).WithMessage("Choose a valid role.");
        RuleFor(x => x.NewPassword).MinimumLength(8).When(x => !string.IsNullOrEmpty(x.NewPassword));
    }
}

public sealed class SaveSubCategoryDtoValidator : AbstractValidator<SaveSubCategoryDto>
{
    public SaveSubCategoryDtoValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Description).NotEmpty().MaximumLength(500);
        RuleFor(x => x.DefaultPriority).IsInEnum();
        RuleFor(x => x.FormType).IsInEnum();
        RuleFor(x => x.SlaWorkingDays).InclusiveBetween(1, 60).WithMessage("SLA must be 1 to 60 working days.");
    }
}
