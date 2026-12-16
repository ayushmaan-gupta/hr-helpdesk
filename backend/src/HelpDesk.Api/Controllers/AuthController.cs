using HelpDesk.Application.Features.Authentication.DTOs;
using HelpDesk.Application.Features.Authentication.Interfaces;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using System.Security.Claims;

namespace HelpDesk.Api.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly IAuthenticationService _authenticationService;

    public AuthController(IAuthenticationService authenticationService)
    {
        _authenticationService = authenticationService;
    }
    [Authorize(Roles = "Requester")]
[HttpGet("requester-access")]
public IActionResult RequesterAccess()
{
    return Ok(new
    {
        message = "Access granted to Requester.",
        email = User.FindFirst(ClaimTypes.Email)?.Value
                ?? User.FindFirst("email")?.Value,
        role = User.FindFirst("role")?.Value
    });
}
[Authorize(Roles = "Admin")]
[HttpGet("admin-access")]
public IActionResult AdminAccess()
{
    return Ok(new
    {
        message = "Access granted to Admin."
    });
}

    [HttpPost("register")]
    public async Task<IActionResult> Register(RegisterRequest request)
    {
        var result = await _authenticationService.RegisterAsync(request);

        if (!result.Succeeded)
        {
            return BadRequest(new
            {
                message = "Registration failed.",
                errors = result.Errors
            });
        }

        return Ok(new
        {
            message = "Registration successful."
        });
    }

    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginRequest request)
    {
        var result = await _authenticationService.LoginAsync(request);

        if (!result.Succeeded)
        {
            return Unauthorized(new
            {
                message = "Login failed.",
                errors = result.Errors
            });
        }

        return Ok(new
        {
            token = result.Token,
            expiresAtUtc = result.ExpiresAtUtc
        });
    }
}