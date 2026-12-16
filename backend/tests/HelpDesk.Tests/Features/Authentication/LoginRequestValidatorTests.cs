using FluentValidation.TestHelper;
using HelpDesk.Application.Features.Authentication.DTOs;
using HelpDesk.Application.Features.Authentication.Validators;

namespace HelpDesk.Tests.Features.Authentication;

public class LoginRequestValidatorTests
{
    private readonly LoginRequestValidator _validator = new();

    [Fact]
    public void Should_Pass_When_Request_Is_Valid()
    {
        var request = new LoginRequest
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
        var request = new LoginRequest
        {
            Email = "invalid-email",
            Password = "Test@12345"
        };

        var result = _validator.TestValidate(request);

        result.ShouldHaveValidationErrorFor(x => x.Email);
    }

    [Fact]
    public void Should_Fail_When_Password_Is_Empty()
    {
        var request = new LoginRequest
        {
            Email = "test@example.com",
            Password = ""
        };

        var result = _validator.TestValidate(request);

        result.ShouldHaveValidationErrorFor(x => x.Password);
    }
}