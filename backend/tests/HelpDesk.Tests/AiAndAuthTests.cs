using HelpDesk.Application.Common;
using HelpDesk.Application.Dtos;
using HelpDesk.Application.Interfaces;
using HelpDesk.Application.Rules;
using HelpDesk.Infrastructure.Identity;
using HelpDesk.Infrastructure.Services;
using HelpDesk.Infrastructure.Settings;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;

namespace HelpDesk.Tests;

public class AiConfidentialityTests
{
    private static readonly AiLetterInput Input = new("Asha Rao", "Verification", "Bank loan", "HDFC Bank");

    [Fact]
    public void Guard_blocks_confidential_requests()
    {
        Assert.Throws<ForbiddenException>(() => ConfidentialityGuard.EnsureAiAllowed(true));
    }

    [Fact]
    public async Task AI_service_refuses_confidential_data_before_doing_anything()
    {
        var svc = new AiAssistantService(new AppSettings(), NullLogger<AiAssistantService>.Instance);
        await Assert.ThrowsAsync<ForbiddenException>(() => svc.GenerateLetterDraftAsync(Input, true, CancellationToken.None));
    }

    [Fact]
    public async Task Without_an_api_key_the_template_fallback_is_returned()
    {
        var svc = new AiAssistantService(new AppSettings(), NullLogger<AiAssistantService>.Instance);
        var draft = await svc.GenerateLetterDraftAsync(Input, false, CancellationToken.None);
        Assert.Equal("template", draft.Source);
        Assert.Contains("Asha Rao", draft.Text);
    }
}

public class AuthServiceLockoutTests
{
    private static Mock<UserManager<ApplicationUser>> UserManagerMock() =>
        new(Mock.Of<IUserStore<ApplicationUser>>(), null!, null!, null!, null!, null!, null!, null!, null!);

    private static AuthService Build(Mock<UserManager<ApplicationUser>> um) =>
        new(um.Object, Mock.Of<ITokenService>(), Mock.Of<ICurrentUser>(), NullLogger<AuthService>.Instance, new AppSettings());

    [Fact]
    public async Task Unknown_email_gets_the_generic_error()
    {
        var um = UserManagerMock();
        um.Setup(m => m.FindByEmailAsync(It.IsAny<string>())).ReturnsAsync((ApplicationUser?)null);

        var ex = await Assert.ThrowsAsync<UnauthorizedAppException>(
            () => Build(um).LoginAsync(new LoginRequest("nobody@x.com", "Whatever1!"), CancellationToken.None));
        Assert.Equal("Invalid email or password.", ex.Message);
    }

    [Fact]
    public async Task Wrong_password_counts_a_failure_and_returns_the_generic_error()
    {
        var user = new ApplicationUser { Id = Guid.NewGuid(), Email = "a@x.com", FullName = "A" };
        var um = UserManagerMock();
        um.Setup(m => m.FindByEmailAsync("a@x.com")).ReturnsAsync(user);
        um.Setup(m => m.IsLockedOutAsync(user)).ReturnsAsync(false);
        um.Setup(m => m.CheckPasswordAsync(user, It.IsAny<string>())).ReturnsAsync(false);
        um.Setup(m => m.AccessFailedAsync(user)).ReturnsAsync(IdentityResult.Success);

        var ex = await Assert.ThrowsAsync<UnauthorizedAppException>(
            () => Build(um).LoginAsync(new LoginRequest("a@x.com", "bad"), CancellationToken.None));

        Assert.Equal("Invalid email or password.", ex.Message);
        um.Verify(m => m.AccessFailedAsync(user), Times.Once);
    }

    [Fact]
    public async Task Fifth_failure_tells_the_user_the_account_is_locked()
    {
        var user = new ApplicationUser { Id = Guid.NewGuid(), Email = "a@x.com", FullName = "A" };
        var um = UserManagerMock();
        um.Setup(m => m.FindByEmailAsync("a@x.com")).ReturnsAsync(user);
        um.SetupSequence(m => m.IsLockedOutAsync(user)).ReturnsAsync(false).ReturnsAsync(true);
        um.Setup(m => m.CheckPasswordAsync(user, It.IsAny<string>())).ReturnsAsync(false);
        um.Setup(m => m.AccessFailedAsync(user)).ReturnsAsync(IdentityResult.Success);

        var ex = await Assert.ThrowsAsync<UnauthorizedAppException>(
            () => Build(um).LoginAsync(new LoginRequest("a@x.com", "bad"), CancellationToken.None));
        Assert.Contains("locked", ex.Message);
    }

    [Fact]
    public async Task Locked_account_is_refused_even_with_the_right_password()
    {
        var user = new ApplicationUser { Id = Guid.NewGuid(), Email = "a@x.com", FullName = "A" };
        var um = UserManagerMock();
        um.Setup(m => m.FindByEmailAsync("a@x.com")).ReturnsAsync(user);
        um.Setup(m => m.IsLockedOutAsync(user)).ReturnsAsync(true);

        await Assert.ThrowsAsync<UnauthorizedAppException>(
            () => Build(um).LoginAsync(new LoginRequest("a@x.com", "Right1!pass"), CancellationToken.None));
        um.Verify(m => m.CheckPasswordAsync(It.IsAny<ApplicationUser>(), It.IsAny<string>()), Times.Never);
    }

    [Fact]
    public async Task Password_reset_request_for_unknown_email_returns_without_sending()
    {
        var um = UserManagerMock();
        um.Setup(m => m.FindByEmailAsync("nobody@x.com")).ReturnsAsync((ApplicationUser?)null);

        await Build(um).RequestPasswordResetAsync(new PasswordResetRequest("nobody@x.com"), CancellationToken.None);

        um.Verify(m => m.GeneratePasswordResetTokenAsync(It.IsAny<ApplicationUser>()), Times.Never);
    }

    [Fact]
    public async Task Invalid_password_reset_token_is_rejected()
    {
        var user = new ApplicationUser { Id = Guid.NewGuid(), Email = "a@x.com", FullName = "A" };
        var um = UserManagerMock();
        um.Setup(m => m.FindByEmailAsync("a@x.com")).ReturnsAsync(user);
        um.Setup(m => m.ResetPasswordAsync(user, "expired-token", "NewPassword1!"))
            .ReturnsAsync(IdentityResult.Failed(new IdentityError { Code = "InvalidToken" }));

        var succeeded = await Build(um).CompletePasswordResetAsync(
            new CompletePasswordResetRequest("a@x.com", "expired-token", "NewPassword1!"),
            CancellationToken.None);

        Assert.False(succeeded);
    }

    [Fact]
    public async Task Successful_login_resets_the_failure_counter()
    {
        var user = new ApplicationUser { Id = Guid.NewGuid(), Email = "a@x.com", FullName = "A" };
        var um = UserManagerMock();
        um.Setup(m => m.FindByEmailAsync("a@x.com")).ReturnsAsync(user);
        um.Setup(m => m.IsLockedOutAsync(user)).ReturnsAsync(false);
        um.Setup(m => m.CheckPasswordAsync(user, "Right1!pass")).ReturnsAsync(true);
        um.Setup(m => m.GetRolesAsync(user)).ReturnsAsync(new List<string> { Roles.Requester });
        um.Setup(m => m.ResetAccessFailedCountAsync(user)).ReturnsAsync(IdentityResult.Success);

        var tokens = new Mock<ITokenService>();
        tokens.Setup(t => t.Create(It.IsAny<UserProfileDto>())).Returns(("jwt", DateTimeOffset.UtcNow.AddHours(1)));
        var svc = new AuthService(um.Object, tokens.Object, Mock.Of<ICurrentUser>(), NullLogger<AuthService>.Instance, new AppSettings());

        var result = await svc.LoginAsync(new LoginRequest("a@x.com", "Right1!pass"), CancellationToken.None);

        Assert.Equal("jwt", result.Token);
        Assert.Equal("/my-requests", result.LandingPath);
        um.Verify(m => m.ResetAccessFailedCountAsync(user), Times.Once);
    }
}
