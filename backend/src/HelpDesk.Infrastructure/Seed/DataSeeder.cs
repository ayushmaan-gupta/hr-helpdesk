using HelpDesk.Application.Common;
using HelpDesk.Domain.Entities;
using HelpDesk.Domain.Enums;
using HelpDesk.Infrastructure.Identity;
using HelpDesk.Infrastructure.Persistence;
using HelpDesk.Infrastructure.Settings;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace HelpDesk.Infrastructure.Seed;

public static class DatabaseInitializer
{
    /// <summary>Creates the schema (migrations when present, otherwise from the model), then seeds. Retries while the DB starts.</summary>
    public static async Task InitializeAsync(IServiceProvider sp, CancellationToken ct = default)
    {
        using var scope = sp.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<HelpDeskDbContext>();
        var log = scope.ServiceProvider.GetRequiredService<ILoggerFactory>().CreateLogger("DatabaseInitializer");

        for (var attempt = 1; ; attempt++)
        {
            try
            {
                if (db.Database.GetMigrations().Any()) await db.Database.MigrateAsync(ct);
                else await db.Database.EnsureCreatedAsync(ct);
                break;
            }
            catch (Exception ex) when (attempt < 15)
            {
                log.LogWarning("Database not ready yet (attempt {Attempt}): {Error}", attempt, ex.GetType().Name);
                await Task.Delay(TimeSpan.FromSeconds(2), ct);
            }
        }

        await IdentityRoleSeeder.SeedRolesAsync(sp);
        await DataSeeder.SeedAsync(sp, ct);
    }
}

public static class DataSeeder
{
    public static readonly (string Email, string Name, string Role, string Dept)[] Users =
    [
        ("admin@helpdesk.local", "Neha Kapoor", Roles.Admin, "HR Operations"),
        ("hrmanager@helpdesk.local", "Vikram Sethi", Roles.HrManager, "Human Resources"),
        ("priya@helpdesk.local", "Priya Sharma", Roles.Assignee, "Human Resources"),
        ("rohan@helpdesk.local", "Rohan Verma", Roles.Assignee, "Human Resources"),
        ("ayushman@helpdesk.local", "Ayushman Singh", Roles.Requester, "Engineering"),
        ("ananya@helpdesk.local", "Ananya Rao", Roles.Requester, "Finance")
    ];

    public static async Task SeedAsync(IServiceProvider sp, CancellationToken ct = default)
    {
        using var scope = sp.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<HelpDeskDbContext>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var settings = scope.ServiceProvider.GetRequiredService<AppSettings>();

        // Category and sub-categories
        var category = await db.Categories.FirstOrDefaultAsync(ct);
        if (category is null)
        {
            category = new Category("HR HelpDesk", "Requests for HR documents, benefits, records and guidance.");
            db.Categories.Add(category);
            await db.SaveChangesAsync(ct);
        }

        if (!await db.SubCategories.AnyAsync(ct))
        {
            db.SubCategories.AddRange(
                new SubCategory(category.Id, "Employment Letters", "Verification, salary and experience letters. Needs HR Manager approval.", Priority.Medium, 3, requiresApproval: true, formType: FormType.EmploymentLetter),
                new SubCategory(category.Id, "Onboarding & Offboarding", "Joining formalities and exit clearance.", Priority.Medium, 5),
                new SubCategory(category.Id, "Benefits & Insurance", "Add dependents, claims guidance and benefit questions.", Priority.Medium, 5),
                new SubCategory(category.Id, "Grievance (Confidential)", "A private complaint. Only you, the assigned HR agent and Admin can see it.", Priority.High, 3, isConfidential: true, formType: FormType.Grievance),
                new SubCategory(category.Id, "Employee Records Update", "Change your name, address or emergency contact. A supporting document is required.", Priority.Medium, 5, requiresAttachment: true, formType: FormType.RecordUpdate),
                new SubCategory(category.Id, "Leave & Attendance Corrections", "Ask HR to correct a record or make an exception. Leave itself is tracked in the attendance system.", Priority.Low, 4, formType: FormType.AttendanceCorrection),
                new SubCategory(category.Id, "Policy Guidance", "Questions about HR policies.", Priority.Low, 2));
            await db.SaveChangesAsync(ct);
        }

        // Users
        Guid? managerId = null;
        foreach (var (email, name, role, dept) in Users)
        {
            var user = await userManager.FindByEmailAsync(email);
            if (user is null)
            {
                user = new ApplicationUser
                {
                    Id = Guid.NewGuid(),
                    UserName = email,
                    Email = email,
                    EmailConfirmed = true,
                    FullName = name,
                    Department = dept,
                    LockoutEnabled = true
                };
                var created = await userManager.CreateAsync(user, settings.SeedPassword);
                if (!created.Succeeded)
                    throw new InvalidOperationException("Seed user failed: " + string.Join(", ", created.Errors.Select(e => e.Description)));
                await userManager.AddToRoleAsync(user, role);
            }

            if (role == Roles.HrManager) managerId = user.Id;
        }

        if (managerId.HasValue)
        {
            foreach (var u in await db.Users.Where(u => u.ReportingManagerId == null && u.Id != managerId).ToListAsync(ct))
                u.ReportingManagerId = managerId;
            await db.SaveChangesAsync(ct);
        }

        // Map both assignees to every sub-category (Admin can change this in the UI).
        var assignees = await (
            from u in db.Users
            join ur in db.UserRoles on u.Id equals ur.UserId
            join r in db.Roles on ur.RoleId equals r.Id
            where r.Name == Roles.Assignee
            select u.Id).ToListAsync(ct);

        if (!await db.AssigneeSubCategories.AnyAsync(ct))
        {
            var subs = await db.SubCategories.Select(s => s.Id).ToListAsync(ct);
            foreach (var a in assignees)
                foreach (var s in subs)
                    db.AssigneeSubCategories.Add(new AssigneeSubCategory(a, s));
            await db.SaveChangesAsync(ct);
        }

        if (settings.SeedDemoData && !await db.HelpDeskRequests.AnyAsync(ct))
            await DemoData.SeedAsync(db, ct);
    }
}
