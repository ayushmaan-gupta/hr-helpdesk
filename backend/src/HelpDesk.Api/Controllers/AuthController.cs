using HelpDesk.Application.Dtos;
using HelpDesk.Application.Interfaces;
using HelpDesk.Api.Infrastructure;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace HelpDesk.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly IAuthService _auth;

    public AuthController(IAuthService auth) => _auth = auth;

    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("login")]
    public async Task<ActionResult<AuthResponse>> Login(LoginRequest request, CancellationToken ct) =>
        Ok(await _auth.LoginAsync(request, ct));

    [HttpPost("password-reset")]
    [AllowAnonymous]
    [EnableRateLimiting("password-reset")]
    public async Task<IActionResult> RequestPasswordReset(PasswordResetRequest request, CancellationToken ct)
    {
        await _auth.RequestPasswordResetAsync(request, ct);
        return NoContent();
    }

    [HttpPost("password-reset/complete")]
    [AllowAnonymous]
    [EnableRateLimiting("password-reset")]
    public async Task<IActionResult> CompletePasswordReset(CompletePasswordResetRequest request, CancellationToken ct)
    {
        if (!await _auth.CompletePasswordResetAsync(request, ct))
        {
            return BadRequest(new ApiError(
                400,
                "invalid_reset_token",
                "This password reset link is invalid or has expired.",
                null,
                HttpContext.TraceIdentifier));
        }

        return NoContent();
    }

    /// <summary>JWTs are stateless: the client discards the token. This endpoint exists for symmetry and audit logs.</summary>
    [HttpPost("logout")]
    [Authorize]
    public IActionResult Logout() => NoContent();

    [HttpGet("me")]
    [Authorize]
    public async Task<ActionResult<UserProfileDto>> Me(CancellationToken ct) =>
        Ok(await _auth.GetProfileAsync(ct));
}
