using FluentValidation;
using HelpDesk.Application.Rules;
using Microsoft.Extensions.DependencyInjection;

namespace HelpDesk.Application.DependencyInjection;

public static class DependencyInjection
{
    public static IServiceCollection AddApplicationServices(this IServiceCollection services)
    {
        services.AddValidatorsFromAssemblyContaining<HelpDesk.Application.Validators.LoginRequestValidator>();
        return services;
    }
}
