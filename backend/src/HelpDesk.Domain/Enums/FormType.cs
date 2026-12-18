namespace HelpDesk.Domain.Enums;

/// <summary>Which request form a sub-category uses. Stored on the sub-category so Admin can rename it freely.</summary>
public enum FormType
{
    Generic = 1,
    EmploymentLetter = 2,
    RecordUpdate = 3,
    AttendanceCorrection = 4,
    Grievance = 5
}
