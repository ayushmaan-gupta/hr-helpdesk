using FluentValidation.TestHelper;
using HelpDesk.Application.Features.Authentication.DTOs;
using HelpDesk.Application.Features.Authentication.Validators;

namespace HelpDesk.Tests.Features.Authentication;

public class RegisterRequestValidatorTests
{
    private readonly RegisterRequestValidator _validator = new();

    [Fact]
    public void Should_Pass_When_Request_Is_Valid()
    {
        var request = new RegisterRequest
        {
            Email = "test@example.com",
            Password = "Test@12345"
        };

        var result = _validator.TestValidate(request);

        result.ShouldNotHaveAnyValidationErrors();
    }

    [Fact]
    public void Should_Fail_When_Email_Is_Invalid()
    {
        var request = new RegisterRequest
        {
            Email = "invalid-email",
            Password = "Test@12345"
        };

        var result = _validator.TestValidate(request);

        result.ShouldHaveValidationErrorFor(x => x.Email);
    }

    [Fact]
    public void Should_Fail_When_Password_Is_Weak()
    {
        var request = new RegisterRequest
        {
            Email = "test@example.com",
            Password = "weak"
        };

        var result = _validator.TestValidate(request);

        result.ShouldHaveValidationErrorFor(x => x.Password);
    }
}