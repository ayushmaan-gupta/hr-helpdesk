using HelpDesk.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace HelpDesk.Infrastructure.Services;

public sealed record UserInfo(Guid Id, string FullName, string Email, string Role, bool IsActive, bool IsAvailable);

/// <summary>Looks up display names, roles and e-mail addresses for user ids.</summary>
public sealed class UserDirectory
{
    private readonly HelpDeskDbContext _db;

    public UserDirectory(HelpDeskDbContext db) => _db = db;

    private IQueryable<UserInfo> Query(IEnumerable<Guid>? ids = null)
    {
        var users = _db.Users.AsNoTracking();
        if (ids is not null)
            users = users.Where(u => ids.Contains(u.Id));

        return
        from u in users
        join ur in _db.UserRoles on u.Id equals ur.UserId into urs
        from ur in urs.DefaultIfEmpty()
        join r in _db.Roles on ur.RoleId equals r.Id into rs
        from r in rs.DefaultIfEmpty()
        select new UserInfo(u.Id, u.FullName, u.Email ?? string.Empty, r.Name ?? string.Empty, u.IsActive, u.IsAvailable);
    }

    public async Task<Dictionary<Guid, UserInfo>> GetAsync(IEnumerable<Guid> ids, CancellationToken ct)
    {
        var list = ids.Where(i => i != Guid.Empty).Distinct().ToList();
        if (list.Count == 0) return new Dictionary<Guid, UserInfo>();

        var rows = await Query(list).ToListAsync(ct);
        return rows.GroupBy(r => r.Id).ToDictionary(g => g.Key, g => g.First());
    }

    public async Task<UserInfo?> GetOneAsync(Guid id, CancellationToken ct) =>
        (await GetAsync(new[] { id }, ct)).GetValueOrDefault(id);

    public async Task<List<string>> EmailsForRoleAsync(string role, CancellationToken ct)
    {
        var rows =
            await (from u in _db.Users.AsNoTracking()
                   join ur in _db.UserRoles on u.Id equals ur.UserId
                   join r in _db.Roles on ur.RoleId equals r.Id
                   where r.Name == role && u.IsActive
                   select u.Email).ToListAsync(ct);

        return rows.Where(email => !string.IsNullOrEmpty(email))
            .Select(email => email!)
            .Distinct()
            .ToList();
    }

    public static string NameOf(Dictionary<Guid, UserInfo> map, Guid id) =>
        id == Guid.Empty ? "System" : map.TryGetValue(id, out var u) ? u.FullName : "Unknown user";
}
