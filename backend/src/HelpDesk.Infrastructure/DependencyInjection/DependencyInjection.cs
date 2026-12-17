using HelpDesk.Application.Features.Authentication.Interfaces;
using HelpDesk.Infrastructure.Identity;
using HelpDesk.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using HelpDesk.Application.Features.Categories.Interfaces;
using HelpDesk.Infrastructure.Features.Categories;
using HelpDesk.Application.Features.Requests.Interfaces;
using HelpDesk.Infrastructure.Features.Requests;

namespace HelpDesk.Infrastructure.DependencyInjection;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructureServices(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.AddDbContext<HelpDeskDbContext>(options =>
            options.UseNpgsql(
                configuration.GetConnectionString("DefaultConnection")));

        services
            .AddIdentityCore<ApplicationUser>(options =>
            {
                options.Password.RequiredLength = 8;
                options.Password.RequireDigit = true;
                options.Password.RequireLowercase = true;
                options.Password.RequireUppercase = true;
                options.Password.RequireNonAlphanumeric = true;

                options.Lockout.DefaultLockoutTimeSpan =
                    TimeSpan.FromMinutes(15);

                options.Lockout.MaxFailedAccessAttempts = 5;
                options.Lockout.AllowedForNewUsers = true;

                options.User.RequireUniqueEmail = true;
            })
            .AddRoles<IdentityRole<Guid>>()
            .AddEntityFrameworkStores<HelpDeskDbContext>()
            .AddSignInManager();

        services.AddScoped<IAuthenticationService, AuthenticationService>();
        services.AddScoped<ISubCategoryService, SubCategoryService>();
        services.AddScoped<IRequestService, RequestService>();

        return services;
    }
}