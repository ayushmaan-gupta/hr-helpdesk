using System.Security.Claims;
using HelpDesk.Application.Dtos;
using HelpDesk.Application.Interfaces;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace HelpDesk.Api.Infrastructure;

public sealed class JwtTokenService : ITokenService
{
    private readonly SymmetricSecurityKey _key;
    private readonly string _issuer;
    private readonly string _audience;
    private readonly int _minutes;

    public JwtTokenService(IConfiguration config)
    {
        _key = new SymmetricSecurityKey(Convert.FromBase64String(
            config["Jwt:SecretKey"] ?? throw new InvalidOperationException("Jwt:SecretKey is missing.")));
        _issuer = config["Jwt:Issuer"] ?? throw new InvalidOperationException("Jwt:Issuer is missing.");
        _audience = config["Jwt:Audience"] ?? throw new InvalidOperationException("Jwt:Audience is missing.");
        _minutes = int.TryParse(config["Jwt:ExpiryMinutes"], out var m) ? m : 60;
    }

    public (string Token, DateTimeOffset ExpiresAtUtc) Create(UserProfileDto user)
    {
        var expires = DateTimeOffset.UtcNow.AddMinutes(_minutes);

        var descriptor = new SecurityTokenDescriptor
        {
            Subject = new ClaimsIdentity(new[]
            {
                new Claim("sub", user.Id.ToString()),
                new Claim("email", user.Email),
                new Claim("name", user.FullName),
                new Claim("role", user.Role),
                new Claim("jti", Guid.NewGuid().ToString("N"))
            }),
            Expires = expires.UtcDateTime,
            Issuer = _issuer,
            Audience = _audience,
            SigningCredentials = new SigningCredentials(_key, SecurityAlgorithms.HmacSha256)
        };

        return (new JsonWebTokenHandler().CreateToken(descriptor), expires);
    }
}
