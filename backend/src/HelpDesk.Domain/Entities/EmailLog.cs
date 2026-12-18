using HelpDesk.Domain.Common;

namespace HelpDesk.Domain.Entities;

public class EmailLog : BaseEntity
{
    public Guid? HelpDeskRequestId { get; private set; }
    public string EventType { get; private set; } = string.Empty;
    public string ToAddress { get; private set; } = string.Empty;
    public string Subject { get; private set; } = string.Empty;
    public bool Succeeded { get; private set; }
    public string? Error { get; private set; }

    private EmailLog() { }

    public EmailLog(Guid? requestId, string eventType, string toAddress, string subject, bool succeeded, string? error)
    {
        HelpDeskRequestId = requestId;
        EventType = eventType;
        ToAddress = toAddress;
        Subject = subject;
        Succeeded = succeeded;
        Error = error;
    }
}
