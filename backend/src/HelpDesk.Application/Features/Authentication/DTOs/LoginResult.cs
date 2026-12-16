namespace HelpDesk.Application.Features.Authentication.DTOs;

public class LoginResult
{
    public bool Succeeded { get; set; }
    public string? Token { get; set; }
    public DateTime? ExpiresAtUtc { get; set; }
    public List<string> Errors { get; set; } = [];
}
