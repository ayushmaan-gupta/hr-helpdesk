using HelpDesk.Application.Interfaces;
using HelpDesk.Infrastructure.Persistence;
using HelpDesk.Infrastructure.Seed;
using HelpDesk.Infrastructure.Settings;
using Microsoft.EntityFrameworkCore;

namespace HelpDesk.Infrastructure.Services;

public sealed class TestSupportService : ITestSupportService
{
    private readonly HelpDeskDbContext _db;
    private readonly IServiceProvider _sp;
    private readonly AppSettings _settings;

    public TestSupportService(HelpDeskDbContext db, IServiceProvider sp, AppSettings settings)
    {
        _db = db;
        _sp = sp;
        _settings = settings;
    }

    public async Task ResetAsync(CancellationToken ct)
    {
        await _db.EmailLogs.ExecuteDeleteAsync(ct);
        await _db.StatusHistories.ExecuteDeleteAsync(ct);
        await _db.PriorityHistories.ExecuteDeleteAsync(ct);
        await _db.AssignmentHistories.ExecuteDeleteAsync(ct);
        await _db.RequestComments.ExecuteDeleteAsync(ct);
        await _db.RequestAttachments.ExecuteDeleteAsync(ct);
        await _db.RequestApprovals.ExecuteDeleteAsync(ct);
        await _db.HelpDeskRequests.ExecuteDeleteAsync(ct);

        // Seeded accounts back to a clean state.
        await _db.Users.ExecuteUpdateAsync(s => s
            .SetProperty(u => u.IsActive, true)
            .SetProperty(u => u.IsAvailable, true)
            .SetProperty(u => u.AccessFailedCount, 0)
            .SetProperty(u => u.LockoutEnd, (DateTimeOffset?)null), ct);

        try
        {
            if (Directory.Exists(_settings.StorageRoot))
                foreach (var f in Directory.GetFiles(_settings.StorageRoot, "*.bin")) File.Delete(f);
        }
        catch (IOException) { /* best effort */ }

        await DataSeeder.SeedAsync(_sp, ct);
    }
}
