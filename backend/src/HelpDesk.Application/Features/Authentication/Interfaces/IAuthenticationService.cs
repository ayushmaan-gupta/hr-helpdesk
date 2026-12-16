using HelpDesk.Application.Features.Authentication.DTOs;

namespace HelpDesk.Application.Features.Authentication.Interfaces;

public interface IAuthenticationService
{
    Task<RegistrationResult> RegisterAsync(RegisterRequest request);

    Task<LoginResult> LoginAsync(LoginRequest request);
}