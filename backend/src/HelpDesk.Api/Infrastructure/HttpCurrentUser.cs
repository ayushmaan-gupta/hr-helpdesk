using System.Security.Claims;
using HelpDesk.Application.Common;

namespace HelpDesk.Api.Infrastructure;

public sealed class HttpCurrentUser : ICurrentUser
{
    private readonly ClaimsPrincipal? _user;

    public HttpCurrentUser(IHttpContextAccessor accessor) => _user = accessor.HttpContext?.User;

    public bool IsAuthenticated => _user?.Identity?.IsAuthenticated == true;

    public Guid UserId
    {
        get
        {
            var raw = _user?.FindFirst("sub")?.Value ?? _user?.FindFirst(ClaimTypes.NameIdentifier)?.Value;
            return Guid.TryParse(raw, out var id) ? id : throw new UnauthorizedAppException("Please sign in.");
        }
    }

    public string Role => _user?.FindFirst("role")?.Value ?? _user?.FindFirst(ClaimTypes.Role)?.Value ?? string.Empty;

    public string Name => _user?.FindFirst("name")?.Value ?? string.Empty;
}
