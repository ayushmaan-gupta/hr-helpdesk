using System.Net;
using System.Net.Mail;
using HelpDesk.Application.Interfaces;
using HelpDesk.Domain.Entities;
using HelpDesk.Infrastructure.Persistence;
using HelpDesk.Infrastructure.Settings;
using Microsoft.Extensions.Logging;

namespace HelpDesk.Infrastructure.Services;

/// <summary>Sends the automatic e-mails. A mail failure is logged and stored, and never reaches the caller.</summary>
public sealed class NotificationService : INotificationService
{
    private readonly AppSettings _settings;
    private readonly HelpDeskDbContext _db;
    private readonly ILogger<NotificationService> _log;

    public NotificationService(AppSettings settings, HelpDeskDbContext db, ILogger<NotificationService> log)
    {
        _settings = settings;
        _db = db;
        _log = log;
    }

    public async Task SendAsync(NotificationMessage m, CancellationToken ct)
    {
        try
        {
            var (subject, body) = Compose(m);
            foreach (var to in m.ToEmails.Where(e => !string.IsNullOrWhiteSpace(e)).Distinct(StringComparer.OrdinalIgnoreCase))
            {
                await SendOneAsync(m, to, subject, body, ct);
            }
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "Notification {Event} for {Reference} failed unexpectedly.", m.Event, m.ReferenceNumber);
        }
    }

    private async Task SendOneAsync(NotificationMessage m, string to, string subject, string body, CancellationToken ct)
    {
        string? error = null;
        try
        {
            if (!_settings.Smtp.Enabled)
            {
                error = "SMTP is not configured.";
            }
            else
            {
                using var client = new SmtpClient(_settings.Smtp.Host, _settings.Smtp.Port)
                {
                    EnableSsl = _settings.Smtp.UseSsl,
                    Timeout = 5000
                };
                if (!string.IsNullOrEmpty(_settings.Smtp.User))
                    client.Credentials = new NetworkCredential(_settings.Smtp.User, _settings.Smtp.Password);

                using var mail = new MailMessage(_settings.Smtp.From, to, subject, body) { IsBodyHtml = true };
                await client.SendMailAsync(mail, ct);
            }
        }
        catch (Exception ex)
        {
            // Log the type only: exception text can contain addresses or server details.
            error = ex.GetType().Name;
            _log.LogWarning("E-mail '{Event}' for {Reference} could not be sent ({Error}).", m.Event, m.ReferenceNumber, error);
        }

        try
        {
            _db.EmailLogs.Add(new EmailLog(m.RequestId, m.Event.ToString(), to, subject, error is null, error));
            await _db.SaveChangesAsync(ct);
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "Could not write the e-mail log entry.");
        }
    }

    private (string Subject, string Body) Compose(NotificationMessage m)
    {
        var link = $"{_settings.BaseUrl}/requests/{m.RequestId}";
        var headline = m.Event switch
        {
            NotificationEvent.Created => "Your request was received",
            NotificationEvent.Assigned => "A request was assigned to you",
            NotificationEvent.StatusChanged => "A request changed status",
            NotificationEvent.Resolved => "Your request was resolved",
            NotificationEvent.Reopened => "A request was reopened",
            NotificationEvent.ApprovalRequested => "A request needs your approval",
            NotificationEvent.ApprovalDecided => "A decision was made on your request",
            _ => "No assignee is available for a request"
        };

        var subject = $"[{m.ReferenceNumber}] {headline}";

        // Confidential requests: no title, no description, no notes.
        var detail = m.IsConfidential
            ? "<p>A confidential request was updated. Sign in to view it.</p>"
            : $"<p><strong>{WebUtility.HtmlEncode(m.Title ?? string.Empty)}</strong></p>"
              + (string.IsNullOrWhiteSpace(m.Note) ? string.Empty : $"<p>{WebUtility.HtmlEncode(m.Note)}</p>");

        var body =
            $"<div style=\"font-family:Segoe UI,Arial,sans-serif;max-width:520px\">" +
            $"<h2 style=\"margin:0 0 8px\">{headline}</h2>" +
            $"<p style=\"margin:0 0 12px;color:#555\">Reference <strong>{m.ReferenceNumber}</strong> &middot; Status <strong>{WebUtility.HtmlEncode(m.Status)}</strong></p>" +
            detail +
            $"<p><a href=\"{link}\">Open request</a></p></div>";

        return (subject, body);
    }
}
