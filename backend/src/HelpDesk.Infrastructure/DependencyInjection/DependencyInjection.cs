
using HelpDesk.Application.Interfaces;
using HelpDesk.Application.Rules;
using HelpDesk.Infrastructure.Identity;
using HelpDesk.Infrastructure.Persistence;
using HelpDesk.Infrastructure.Services;
using HelpDesk.Infrastructure.Settings;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace HelpDesk.Infrastructure.DependencyInjection;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructureServices(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.AddDbContext<HelpDeskDbContext>(options =>
            options.UseNpgsql(
                configuration.GetConnectionString("DefaultConnection")
            )
        );

        services
            .AddIdentityCore<ApplicationUser>(options =>
            {
                // Password policy
                options.Password.RequiredLength = 8;
                options.Password.RequireDigit = true;
                options.Password.RequireLowercase = true;
                options.Password.RequireUppercase = true;
                options.Password.RequireNonAlphanumeric = true;

                // Account lockout policy
                options.Lockout.DefaultLockoutTimeSpan =
                    TimeSpan.FromMinutes(15);

                options.Lockout.MaxFailedAccessAttempts = 5;
                options.Lockout.AllowedForNewUsers = true;

                // User policy
                options.User.RequireUniqueEmail = true;
            })
            .AddRoles<IdentityRole<Guid>>()
            .AddEntityFrameworkStores<HelpDeskDbContext>()
            .AddDefaultTokenProviders();

        var settings = AppSettings.From(configuration);
        services.AddSingleton(settings);
        services.AddSingleton(new WorkingDayCalculator(settings.Holidays));
        services.AddSingleton<AttachmentStore>();
        services.AddSingleton<IAiAssistantService, AiAssistantService>();

        services.AddScoped<UserDirectory>();
        services.AddScoped<AssignmentEngine>();
        services.AddScoped<INotificationService, NotificationService>();
        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<IUserService, UserService>();
        services.AddScoped<ISubCategoryService, SubCategoryService>();
        services.AddScoped<IRequestService, RequestService>();
        services.AddScoped<IDashboardService, DashboardService>();
        services.AddScoped<ITestSupportService, TestSupportService>();

        return services;
    }
}
