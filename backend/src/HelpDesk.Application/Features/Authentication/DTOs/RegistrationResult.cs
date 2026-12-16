namespace HelpDesk.Application.Features.Authentication.DTOs;

public class RegistrationResult
{
    public bool Succeeded { get; set; }

    public List<string> Errors { get; set; } = [];
}