namespace HelpDesk.Application.Dtos;

public sealed record LoginRequest(string Email, string Password);

public sealed record PasswordResetRequest(string Email);

public sealed record CompletePasswordResetRequest(string Email, string Token, string NewPassword);

public sealed record UserProfileDto(Guid Id, string FullName, string Email, string Role, string? Department);

public sealed record AuthResponse(string Token, DateTimeOffset ExpiresAtUtc, UserProfileDto User, string LandingPath);
