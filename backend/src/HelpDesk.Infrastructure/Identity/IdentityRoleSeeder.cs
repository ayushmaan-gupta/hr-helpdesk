
using HelpDesk.Application.Common;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;

namespace HelpDesk.Infrastructure.Identity;

public static class IdentityRoleSeeder
{
    private static readonly string[] RoleNames =
    [
        "Requester",
        "Assignee",
        "Admin",
        Roles.Manager
    ];

    public static async Task SeedRolesAsync(IServiceProvider serviceProvider)
    {
        using var scope = serviceProvider.CreateScope();

        var roleManager = scope.ServiceProvider
            .GetRequiredService<RoleManager<IdentityRole<Guid>>>();

        var oldManagerRole = await roleManager.FindByNameAsync("HR Manager");
        if (oldManagerRole is not null)
        {
            if (await roleManager.RoleExistsAsync(Roles.Manager))
                throw new InvalidOperationException("Both 'HR Manager' and 'Manager' roles exist. Resolve the duplicate roles before starting the application.");

            oldManagerRole.Name = Roles.Manager;
            var renameResult = await roleManager.UpdateAsync(oldManagerRole);
            if (!renameResult.Succeeded)
            {
                var errors = string.Join(", ", renameResult.Errors.Select(error => error.Description));
                throw new InvalidOperationException($"Failed to rename role 'HR Manager' to '{Roles.Manager}': {errors}");
            }
        }

        foreach (var role in RoleNames)
        {
            if (!await roleManager.RoleExistsAsync(role))
            {
                var result = await roleManager.CreateAsync(
                    new IdentityRole<Guid>(role)
                );

                if (!result.Succeeded)
                {
                    var errors = string.Join(
                        ", ",
                        result.Errors.Select(error => error.Description)
                    );

                    throw new InvalidOperationException(
                        $"Failed to create role '{role}': {errors}"
                    );
                }
            }
        }
    }
}
