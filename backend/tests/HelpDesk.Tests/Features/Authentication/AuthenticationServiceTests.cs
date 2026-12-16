using System.Security.Claims;
using HelpDesk.Application.Features.Authentication.DTOs;
using HelpDesk.Infrastructure.Identity;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Microsoft.AspNetCore.Authentication;
using Moq;

namespace HelpDesk.Tests.Features.Authentication;

public class AuthenticationServiceTests
{
    private readonly Mock<UserManager<ApplicationUser>> _userManager;
    private readonly Mock<SignInManager<ApplicationUser>> _signInManager;
    private readonly IConfiguration _configuration;
    private readonly HelpDesk.Infrastructure.Identity.AuthenticationService _service;
    public AuthenticationServiceTests()
    {
        _userManager = new Mock<UserManager<ApplicationUser>>(
            Mock.Of<IUserStore<ApplicationUser>>(),
            Options.Create(new IdentityOptions()),
            Mock.Of<IPasswordHasher<ApplicationUser>>(),
            Array.Empty<IUserValidator<ApplicationUser>>(),
            Array.Empty<IPasswordValidator<ApplicationUser>>(),
            Mock.Of<ILookupNormalizer>(),
            new IdentityErrorDescriber(),
            Mock.Of<IServiceProvider>(),
            Mock.Of<ILogger<UserManager<ApplicationUser>>>());

        _signInManager = new Mock<SignInManager<ApplicationUser>>(
            _userManager.Object,
            Mock.Of<IHttpContextAccessor>(),
            Mock.Of<IUserClaimsPrincipalFactory<ApplicationUser>>(),
            Options.Create(new IdentityOptions()),
            Mock.Of<ILogger<SignInManager<ApplicationUser>>>(),
            Mock.Of<IAuthenticationSchemeProvider>(),
            Mock.Of<IUserConfirmation<ApplicationUser>>());

        var settings = new Dictionary<string, string?>
        {
            ["Jwt:SecretKey"] = Convert.ToBase64String(new byte[64]),
            ["Jwt:Issuer"] = "HelpDesk.Api",
            ["Jwt:Audience"] = "HelpDesk.Client",
            ["Jwt:ExpiryMinutes"] = "60"
        };

        _configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(settings)
            .Build();

        _service = new HelpDesk.Infrastructure.Identity.AuthenticationService(
            _userManager.Object,
            _signInManager.Object,
            _configuration);
    }

    [Fact]
    public async Task RegisterAsync_ShouldSucceed_WhenUserIsCreated()
    {
        _userManager
            .Setup(x => x.CreateAsync(
                It.IsAny<ApplicationUser>(),
                It.IsAny<string>()))
            .ReturnsAsync(IdentityResult.Success);

        _userManager
            .Setup(x => x.AddToRoleAsync(
                It.IsAny<ApplicationUser>(),
                "Requester"))
            .ReturnsAsync(IdentityResult.Success);

        var result = await _service.RegisterAsync(new RegisterRequest
        {
            Email = "test@example.com",
            Password = "Test@12345"
        });

        Assert.True(result.Succeeded);
        _userManager.Verify(
            x => x.AddToRoleAsync(It.IsAny<ApplicationUser>(), "Requester"),
            Times.Once);
    }

    [Fact]
    public async Task RegisterAsync_ShouldFail_WhenUserCreationFails()
    {
        _userManager
            .Setup(x => x.CreateAsync(
                It.IsAny<ApplicationUser>(),
                It.IsAny<string>()))
            .ReturnsAsync(IdentityResult.Failed(
                new IdentityError { Description = "Email already exists." }));

        var result = await _service.RegisterAsync(new RegisterRequest
        {
            Email = "test@example.com",
            Password = "Test@12345"
        });

        Assert.False(result.Succeeded);
        Assert.Contains("Email already exists.", result.Errors);
    }

    [Fact]
    public async Task RegisterAsync_ShouldDeleteUser_WhenRoleAssignmentFails()
    {
        _userManager
            .Setup(x => x.CreateAsync(
                It.IsAny<ApplicationUser>(),
                It.IsAny<string>()))
            .ReturnsAsync(IdentityResult.Success);

        _userManager
            .Setup(x => x.AddToRoleAsync(
                It.IsAny<ApplicationUser>(),
                "Requester"))
            .ReturnsAsync(IdentityResult.Failed(
                new IdentityError { Description = "Role assignment failed." }));

        _userManager
            .Setup(x => x.DeleteAsync(It.IsAny<ApplicationUser>()))
            .ReturnsAsync(IdentityResult.Success);

        var result = await _service.RegisterAsync(new RegisterRequest
        {
            Email = "test@example.com",
            Password = "Test@12345"
        });

        Assert.False(result.Succeeded);

        _userManager.Verify(
            x => x.DeleteAsync(It.IsAny<ApplicationUser>()),
            Times.Once);
    }

    [Fact]
    public async Task LoginAsync_ShouldFail_WhenPasswordIsIncorrect()
    {
        var user = new ApplicationUser
        {
            Email = "test@example.com",
            UserName = "test@example.com"
        };

        _userManager
            .Setup(x => x.FindByEmailAsync(user.Email))
            .ReturnsAsync(user);

        _signInManager
            .Setup(x => x.CheckPasswordSignInAsync(user, "WrongPassword", true))
            .ReturnsAsync(SignInResult.Failed);

        var result = await _service.LoginAsync(new LoginRequest
        {
            Email = user.Email,
            Password = "WrongPassword"
        });

        Assert.False(result.Succeeded);
        Assert.Contains("Invalid email or password.", result.Errors);
    }

    [Fact]
    public async Task LoginAsync_ShouldFail_WhenAccountIsLocked()
    {
        var user = new ApplicationUser
        {
            Email = "test@example.com",
            UserName = "test@example.com"
        };

        _userManager
            .Setup(x => x.FindByEmailAsync(user.Email))
            .ReturnsAsync(user);

        _signInManager
            .Setup(x => x.CheckPasswordSignInAsync(user, "Test@12345", true))
            .ReturnsAsync(SignInResult.LockedOut);

        var result = await _service.LoginAsync(new LoginRequest
        {
            Email = user.Email,
            Password = "Test@12345"
        });

        Assert.False(result.Succeeded);
        Assert.Contains("Account is locked. Please try again later.", result.Errors);
    }

    [Fact]
    public async Task LoginAsync_ShouldGenerateJwt_WhenCredentialsAreValid()
    {
        var user = new ApplicationUser
        {
            Id = Guid.NewGuid(),
            Email = "test@example.com",
            UserName = "test@example.com"
        };

        _userManager
            .Setup(x => x.FindByEmailAsync(user.Email))
            .ReturnsAsync(user);

        _signInManager
            .Setup(x => x.CheckPasswordSignInAsync(user, "Test@12345", true))
            .ReturnsAsync(SignInResult.Success);

        _userManager
            .Setup(x => x.GetRolesAsync(user))
            .ReturnsAsync(new List<string> { "Requester" });

        var result = await _service.LoginAsync(new LoginRequest
        {
            Email = user.Email,
            Password = "Test@12345"
        });

        Assert.True(result.Succeeded);
        Assert.NotNull(result.Token);
        Assert.NotNull(result.ExpiresAtUtc);

        var token = new System.IdentityModel.Tokens.Jwt.JwtSecurityTokenHandler()
            .ReadJwtToken(result.Token);

        Assert.Contains(
            token.Claims,
            claim => claim.Type == "role" && claim.Value == "Requester");
    }
}