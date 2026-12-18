using System.Text.Json;
using HelpDesk.Application.Common;
using HelpDesk.Application.Rules;
using HelpDesk.Domain.Entities;
using HelpDesk.Domain.Enums;
using HelpDesk.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace HelpDesk.Infrastructure.Seed;

/// <summary>Sample requests so every screen has something to show. Enabled with Seed__DemoData=true.</summary>
public static class DemoData
{
    public static async Task SeedAsync(HelpDeskDbContext db, CancellationToken ct)
    {
        var calc = new WorkingDayCalculator();
        var now = DateTimeOffset.UtcNow;

        var people = await (
            from u in db.Users
            join ur in db.UserRoles on u.Id equals ur.UserId
            join r in db.Roles on ur.RoleId equals r.Id
            select new { u.Id, u.Email, Role = r.Name }).ToListAsync(ct);

        Guid Id(string email) => people.First(p => p.Email == email).Id;
        var admin = Id("admin@helpdesk.local");
        var manager = Id("hrmanager@helpdesk.local");
        var priya = Id("priya@helpdesk.local");
        var rohan = Id("rohan@helpdesk.local");
        var ayushman = Id("ayushman@helpdesk.local");
        var ananya = Id("ananya@helpdesk.local");

        var subs = await db.SubCategories.ToDictionaryAsync(s => s.FormType == FormType.Generic ? s.Name : s.FormType.ToString(), ct);
        SubCategory Sub(string key) => subs[key];

        var year = now.Year;
        var seq = 0;

        HelpDeskRequest Make(string title, string description, SubCategory sub, Guid requester, int daysAgo,
            RequestStatus status, Priority? priority = null, Guid? assignee = null, Dictionary<string, string>? details = null)
        {
            seq++;
            var created = now.AddDays(-daysAgo).AddHours(-seq);
            var conf = sub.IsConfidential;
            var r = new HelpDeskRequest(
                $"HR-{year}-{seq:D4}", title, description, requester, sub.Id,
                priority ?? PriorityRules.ResolveInitial(sub.DefaultPriority, null, conf, sub.FormType), conf,
                details is null ? null : JsonSerializer.Serialize(details));
            r.OverrideCreatedAtForSeed(created);
            r.SetDueDate(calc.AddWorkingDays(created, sub.SlaWorkingDays));
            db.HelpDeskRequests.Add(r);
            db.StatusHistories.Add(Hist(r.Id, RequestStatus.New, RequestStatus.New, requester, "Request created", created));

            if (assignee.HasValue)
            {
                r.AssignTo(assignee.Value);
                db.AssignmentHistories.Add(new AssignmentHistory(r.Id, null, assignee.Value, Guid.Empty, "Auto-assigned by workload", true));
            }

            return r;
        }

        StatusHistory Hist(Guid id, RequestStatus from, RequestStatus to, Guid by, string? reason, DateTimeOffset at)
        {
            var h = new StatusHistory(id, from, to, by, reason);
            h.OverrideCreatedAtForSeed(at);
            return h;
        }

        void Move(HelpDeskRequest r, RequestStatus to, Guid by, string? reason, int hoursAfterCreate)
        {
            var from = r.Status;
            r.SetStatus(to);
            db.StatusHistories.Add(Hist(r.Id, from, to, by, reason, r.CreatedAtUtc.AddHours(hoursAfterCreate)));
        }

        // 1. Letter waiting for approval
        var letter = Sub("EmploymentLetter");
        var l1 = Make("Employment verification letter for home loan", "Need a verification letter for the bank loan application.", letter, ayushman, 1, RequestStatus.New,
            details: new() { ["letterType"] = "Verification", ["purpose"] = "Home loan application", ["addressedTo"] = "HDFC Bank, Kanpur branch" });
        db.RequestApprovals.Add(new RequestApproval(l1.Id, ayushman));
        Move(l1, RequestStatus.WaitingForApproval, Guid.Empty, "Waiting for HR Manager approval", 0);

        // 2. Letter in progress (approved)
        var l2 = Make("Salary certificate for visa application", "Please include the current CTC breakup.", letter, ananya, 3, RequestStatus.New, assignee: priya,
            details: new() { ["letterType"] = "Salary", ["purpose"] = "Visa application", ["addressedTo"] = "Embassy of Germany" });
        var a2 = new RequestApproval(l2.Id, ananya); a2.Approve(manager, "Approved"); db.RequestApprovals.Add(a2);
        Move(l2, RequestStatus.WaitingForApproval, Guid.Empty, "Waiting for HR Manager approval", 0);
        Move(l2, RequestStatus.InProgress, manager, "Approved", 5);

        // 3. Rejected letter
        var l3 = Make("Experience letter for previous role", "Need an experience letter for my earlier team.", letter, ayushman, 6, RequestStatus.New,
            details: new() { ["letterType"] = "Experience", ["purpose"] = "Internal transfer", ["addressedTo"] = "Whom it may concern" });
        var a3 = new RequestApproval(l3.Id, ayushman); a3.Reject(manager, "Internal transfers do not need an experience letter."); db.RequestApprovals.Add(a3);
        Move(l3, RequestStatus.WaitingForApproval, Guid.Empty, "Waiting for HR Manager approval", 0);
        Move(l3, RequestStatus.Resolved, manager, "Rejected: Internal transfers do not need an experience letter.", 4);

        // 4. Benefits, in progress, high priority
        var benefits = Sub("Benefits & Insurance");
        var b1 = Make("Add spouse to health insurance", "Marriage certificate is ready. Please advise on the premium change.", benefits, ayushman, 4, RequestStatus.New, Priority.High, rohan);
        Move(b1, RequestStatus.InProgress, rohan, null, 6);

        // 5. Benefits, blocked
        var b2 = Make("Claim reimbursement is still pending", "The claim from October has not been reimbursed yet.", benefits, ananya, 7, RequestStatus.New, assignee: priya);
        Move(b2, RequestStatus.InProgress, priya, null, 3);
        Move(b2, RequestStatus.Blocked, priya, "Please share the hospital discharge summary.", 20);
        db.RequestComments.Add(new RequestComment(b2.Id, priya, "Could you upload the discharge summary? The insurer asked for it.", false));

        // 6. Policy guidance, resolved
        var policy = Sub("Policy Guidance");
        var p1 = Make("How many work-from-home days are allowed?", "Is there a monthly limit on WFH days?", policy, ananya, 9, RequestStatus.New, assignee: rohan);
        Move(p1, RequestStatus.InProgress, rohan, null, 2);
        Move(p1, RequestStatus.Resolved, rohan, "Answered in comments", 24);
        db.RequestComments.Add(new RequestComment(p1.Id, rohan, "You can work from home up to 8 days a month with your manager's approval.", false));

        // 7. Leave correction, overdue
        var att = Sub("AttendanceCorrection");
        var c1 = Make("Attendance shows absent on 12 Nov", "I was on approved leave but the system shows absent.", att, ayushman, 12, RequestStatus.New, assignee: priya,
            details: new() { ["date"] = now.AddDays(-30).ToString("yyyy-MM-dd"), ["reference"] = "ATT-48213" });
        Move(c1, RequestStatus.InProgress, priya, null, 4);

        // 8. Records update, new
        var rec = Sub("RecordUpdate");
        Make("Update emergency contact", "My emergency contact number has changed.", rec, ananya, 0, RequestStatus.New, assignee: rohan,
            details: new() { ["field"] = "Emergency contact", ["oldValue"] = "+91 98xxxxxx01", ["newValue"] = "+91 98xxxxxx77" });

        // 9. Onboarding, unassigned and new
        var onb = Sub("Onboarding & Offboarding");
        Make("Laptop and access for new joiner", "A new joiner starts on Monday and needs the HR checklist.", onb, ayushman, 0, RequestStatus.New);

        // 10. Grievance, in progress (confidential)
        var gr = Sub("Grievance");
        var g1 = Make("Concern about team conduct", "I would like to discuss a conduct concern privately.", gr, ananya, 2, RequestStatus.New, assignee: priya);
        Move(g1, RequestStatus.InProgress, priya, null, 8);

        // 11. Policy question in progress
        var p2 = Make("Parental leave policy details", "Which documents are needed to apply for parental leave?", policy, ayushman, 2, RequestStatus.New, assignee: priya);
        Move(p2, RequestStatus.InProgress, priya, null, 6);

        // 12. Resolved benefit with history
        var b3 = Make("Nominee change in provident fund", "Please help update my nominee.", benefits, ayushman, 11, RequestStatus.New, assignee: rohan);
        Move(b3, RequestStatus.InProgress, rohan, null, 3);
        Move(b3, RequestStatus.Resolved, rohan, null, 30);

        await db.SaveChangesAsync(ct);
    }
}
