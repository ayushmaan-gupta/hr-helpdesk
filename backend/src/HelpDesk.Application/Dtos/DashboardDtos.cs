namespace HelpDesk.Application.Dtos;

public sealed record CountItem(string Label, int Count);

public sealed record AssigneeLoadItem(Guid UserId, string Name, bool IsAvailable, int Open, int Resolved, int Overdue);

public sealed record TrendPoint(string Date, int Created, int Resolved);

public sealed record AdminDashboardDto(
    int Total,
    int Unassigned,
    int WaitingApproval,
    int Overdue,
    int Unresolved,
    int Resolved,
    IReadOnlyList<CountItem> ByStatus,
    IReadOnlyList<CountItem> ByPriority,
    IReadOnlyList<CountItem> BySubCategory,
    IReadOnlyList<AssigneeLoadItem> ByAssignee,
    IReadOnlyList<TrendPoint> Trend);

public sealed record MyDashboardDto(
    string Role,
    int Open,
    int WaitingApproval,
    int Blocked,
    int Overdue,
    int Resolved,
    int HighPriority);

public sealed record ActivityItemDto(
    string Kind,
    DateTimeOffset At,
    string ActorName,
    Guid RequestId,
    string ReferenceNumber,
    string Summary);
