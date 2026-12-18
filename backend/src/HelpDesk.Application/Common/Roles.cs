namespace HelpDesk.Application.Common;

public static class Roles
{
    public const string Requester = "Requester";
    public const string Assignee = "Assignee";
    public const string Admin = "Admin";
    public const string HrManager = "HR Manager";

    public static readonly string[] All = [Requester, Assignee, Admin, HrManager];

    public static bool IsValid(string? role) => role is not null && All.Contains(role);
}
