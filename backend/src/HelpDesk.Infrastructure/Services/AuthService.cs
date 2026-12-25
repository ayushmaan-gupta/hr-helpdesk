using HelpDesk.Application.Common;
using HelpDesk.Application.Dtos;
using HelpDesk.Application.Interfaces;
using HelpDesk.Infrastructure.Identity;
using HelpDesk.Infrastructure.Persistence;
using HelpDesk.Infrastructure.Settings;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Logging;
using System.Net;
using System.Net.Mail;

namespace HelpDesk.Infrastructure.Services;

public sealed class AuthService : IAuthService
{
    private readonly UserManager<ApplicationUser> _users;
    private readonly ITokenService _tokens;
    private readonly ICurrentUser _me;
    private readonly ILogger<AuthService> _log;
    private readonly AppSettings _settings;

    public AuthService(UserManager<ApplicationUser> users, ITokenService tokens, ICurrentUser me, ILogger<AuthService> log, AppSettings settings)
    {
        _users = users;
        _tokens = tokens;
        _me = me;
        _log = log;
        _settings = settings;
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

    public async Task RequestPasswordResetAsync(PasswordResetRequest request, CancellationToken ct)
    {
        var user = await _users.FindByEmailAsync(request.Email.Trim());
        if (user is null || !user.IsActive || string.IsNullOrWhiteSpace(user.Email)) return;

        var token = await _users.GeneratePasswordResetTokenAsync(user);
        if (!_settings.Smtp.Enabled)
        {
            _log.LogWarning("A password reset was requested but SMTP is not configured.");
            return;
        }

        var resetUrl = $"{_settings.BaseUrl}/reset-password?token={Uri.EscapeDataString(token)}&email={Uri.EscapeDataString(user.Email)}";
        var safeUrl = WebUtility.HtmlEncode(resetUrl);
        var subject = "Reset your HR HelpDesk password";
        var body = $"<div style=\"font-family:Segoe UI,Arial,sans-serif;max-width:520px\">" +
            "<h2>Reset your password</h2>" +
            "<p>Use the link below to choose a new password. If you did not request this, you can ignore this email.</p>" +
            $"<p><a href=\"{safeUrl}\">Reset your password</a></p>" +
            "<p>This link expires after a short time and can only be used once.</p></div>";

        try
        {
            using var client = new SmtpClient(_settings.Smtp.Host, _settings.Smtp.Port)
            {
                EnableSsl = _settings.Smtp.UseSsl,
                Timeout = 5000
            };
            if (!string.IsNullOrEmpty(_settings.Smtp.User))
                client.Credentials = new NetworkCredential(_settings.Smtp.User, _settings.Smtp.Password);

            using var mail = new MailMessage(_settings.Smtp.From, user.Email, subject, body) { IsBodyHtml = true };
            await client.SendMailAsync(mail, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _log.LogError("Password reset email could not be sent ({Error}).", ex.GetType().Name);
        }
    }

    public async Task<bool> CompletePasswordResetAsync(CompletePasswordResetRequest request, CancellationToken ct)
    {
        var user = await _users.FindByEmailAsync(request.Email.Trim());
        if (user is null || !user.IsActive) return false;

        var result = await _users.ResetPasswordAsync(user, request.Token, request.NewPassword);
        return result.Succeeded;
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
        Roles.Manager => "/approvals",
        _ => "/my-requests"
    };
}
