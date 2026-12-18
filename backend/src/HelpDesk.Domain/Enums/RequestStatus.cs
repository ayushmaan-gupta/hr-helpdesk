namespace HelpDesk.Domain.Enums;

public enum RequestStatus
{
    New = 1,
    InProgress = 2,
    Blocked = 3,
    WaitingForApproval = 4,
    Resolved = 5,
    Reopened = 6
}