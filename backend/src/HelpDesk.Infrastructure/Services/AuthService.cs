using HelpDesk.Application.Common;
using HelpDesk.Application.Dtos;
using HelpDesk.Application.Interfaces;
using HelpDesk.Infrastructure.Identity;
using HelpDesk.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Logging;

namespace HelpDesk.Infrastructure.Services;

public sealed class AuthService : IAuthService
{
    private readonly UserManager<ApplicationUser> _users;
    private readonly ITokenService _tokens;
    private readonly ICurrentUser _me;
    private readonly ILogger<AuthService> _log;

    public AuthService(UserManager<ApplicationUser> users, ITokenService tokens, ICurrentUser me, ILogger<AuthService> log)
    {
        _users = users;
        _tokens = tokens;
        _me = me;
        _log = log;
    }

    public async Task<AuthResponse> LoginAsync(LoginRequest request, CancellationToken ct)
    {
        var user = await _users.FindByEmailAsync(request.Email.Trim());

        // Same message for "unknown email", "wrong password" and "deactivated" so nothing leaks.
        if (user is null || !user.IsActive)
        {
            _log.LogWarning("Failed login for an unknown or inactive account.");
            throw new UnauthorizedAppException();
        }

        if (await _users.IsLockedOutAsync(user))
            throw new UnauthorizedAppException("This account is locked after too many failed attempts. Try again later or ask an Admin to unlock it.");

        if (!await _users.CheckPasswordAsync(user, request.Password))
        {
            await _users.AccessFailedAsync(user);

            if (await _users.IsLockedOutAsync(user))
            {
                _log.LogWarning("User {UserId} locked out after repeated failed logins.", user.Id);
                throw new UnauthorizedAppException("Too many failed attempts. This account is now locked for a while.");
            }

            _log.LogWarning("Failed login for user {UserId}.", user.Id);
            throw new UnauthorizedAppException();
        }

        await _users.ResetAccessFailedCountAsync(user);

        var roles = await _users.GetRolesAsync(user);
        var role = roles.FirstOrDefault() ?? Roles.Requester;
        var profile = new UserProfileDto(user.Id, user.FullName, user.Email ?? string.Empty, role, user.Department);
        var (token, expires) = _tokens.Create(profile);

        return new AuthResponse(token, expires, profile, LandingFor(role));
    }

    public async Task<UserProfileDto> GetProfileAsync(CancellationToken ct)
    {
        var user = await _users.FindByIdAsync(_me.UserId.ToString());
        if (user is null || !user.IsActive) throw new UnauthorizedAppException();

        var roles = await _users.GetRolesAsync(user);
        return new UserProfileDto(user.Id, user.FullName, user.Email ?? string.Empty, roles.FirstOrDefault() ?? Roles.Requester, user.Department);
    }

    public static string LandingFor(string role) => role switch
    {
        Roles.Admin => "/admin/dashboard",
        Roles.Assignee => "/assigned",
        Roles.HrManager => "/approvals",
        _ => "/my-requests"
    };
}
