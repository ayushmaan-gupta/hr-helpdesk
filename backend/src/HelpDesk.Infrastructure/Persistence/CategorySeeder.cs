using HelpDesk.Domain.Entities;
using HelpDesk.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace HelpDesk.Infrastructure.Persistence;

public static class CategorySeeder
{
    private const string HrCategoryName = "HR";

    public static async Task SeedAsync(IServiceProvider services)
    {
        using var scope = services.CreateScope();

        var db = scope.ServiceProvider
            .GetRequiredService<HelpDeskDbContext>();

        // 1. Find or create the HR category.
        var category = await db.Categories
            .FirstOrDefaultAsync(x => x.Name == HrCategoryName);

        if (category is null)
        {
            category = new Category(
                "HR",
                "Human Resources requests and employee support.");

            db.Categories.Add(category);

            await db.SaveChangesAsync();
        }

        // 2. Get existing subcategory names.
        var existingNames = await db.SubCategories
            .Where(x => x.CategoryId == category.Id)
            .Select(x => x.Name)
            .ToListAsync();

        var existingNameSet = new HashSet<string>(
            existingNames,
            StringComparer.OrdinalIgnoreCase);

        // 3. Define the seven HR subcategories.
        var subCategories = new List<SubCategory>
        {
            new(
                category.Id,
                "Employment Letters",
                "Verification, salary and experience letters.",
                Priority.Medium,
                3,
                requiresApproval: true),

            new(
                category.Id,
                "Onboarding & Offboarding",
                "Joining formalities and exit clearance.",
                Priority.Medium,
                3),

            new(
                category.Id,
                "Benefits & Insurance",
                "Benefits, dependent additions, claims and guidance.",
                Priority.Medium,
                5),

            new(
                category.Id,
                "Grievance (Confidential)",
                "Private HR complaints with restricted visibility.",
                Priority.High,
                2,
                isConfidential: true),

            new(
                category.Id,
                "Employee Records Update",
                "Changes to name, address and emergency contact.",
                Priority.Medium,
                5,
                requiresAttachment: true),

            new(
                category.Id,
                "Leave & Attendance Corrections",
                "Corrections or exceptions to leave and attendance records.",
                Priority.Low,
                3),

            new(
                category.Id,
                "Policy Guidance",
                "Questions and guidance about HR policies.",
                Priority.Low,
                3)
        };

        // 4. Add only missing subcategories.
        foreach (var subCategory in subCategories)
        {
            if (existingNameSet.Add(subCategory.Name))
            {
                db.SubCategories.Add(subCategory);
            }
        }

        await db.SaveChangesAsync();
    }
}