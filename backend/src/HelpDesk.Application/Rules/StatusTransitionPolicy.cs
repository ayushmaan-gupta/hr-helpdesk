using HelpDesk.Domain.Enums;

namespace HelpDesk.Application.Rules;

public enum TransitionActor { System, Assignee, Admin, Requester }

public enum TransitionOutcome { Allowed, InvalidTransition, NotPermitted }

public sealed record TransitionResult(TransitionOutcome Outcome, string? Message)
{
    public bool IsAllowed => Outcome == TransitionOutcome.Allowed;
}

/// <summary>
/// Pure transition table for the request workflow. No I/O, so it is unit tested on its own.
/// Invalid transitions map to HTTP 409, permission problems to 403.
/// </summary>
public static class StatusTransitionPolicy
{
    private static readonly Dictionary<(RequestStatus From, RequestStatus To), TransitionActor[]> Table = new()
    {
        [(RequestStatus.New, RequestStatus.InProgress)] = [TransitionActor.Assignee, TransitionActor.Admin, TransitionActor.System],
        [(RequestStatus.New, RequestStatus.WaitingForApproval)] = [TransitionActor.System],
        [(RequestStatus.InProgress, RequestStatus.Blocked)] = [TransitionActor.Assignee, TransitionActor.Admin],
        [(RequestStatus.Blocked, RequestStatus.InProgress)] = [TransitionActor.Assignee, TransitionActor.Admin, TransitionActor.System],
        [(RequestStatus.InProgress, RequestStatus.WaitingForApproval)] = [TransitionActor.Assignee, TransitionActor.Admin, TransitionActor.System],
        [(RequestStatus.WaitingForApproval, RequestStatus.InProgress)] = [TransitionActor.Admin, TransitionActor.System],
        // Approved but nobody is available: back to New so it shows in the Admin "unassigned" list.
        [(RequestStatus.WaitingForApproval, RequestStatus.New)] = [TransitionActor.System],
        // Rejection outcome: the request ends here. There is no separate "Rejected" status in the brief.
        [(RequestStatus.WaitingForApproval, RequestStatus.Resolved)] = [TransitionActor.System],
        [(RequestStatus.InProgress, RequestStatus.Resolved)] = [TransitionActor.Assignee, TransitionActor.Admin],
        [(RequestStatus.Resolved, RequestStatus.Reopened)] = [TransitionActor.Requester, TransitionActor.Admin],
        [(RequestStatus.Reopened, RequestStatus.InProgress)] = [TransitionActor.System, TransitionActor.Assignee, TransitionActor.Admin],
    };

    public static TransitionResult Evaluate(RequestStatus from, RequestStatus to, TransitionActor actor)
    {
        if (!Table.TryGetValue((from, to), out var actors))
        {
            return new TransitionResult(
                TransitionOutcome.InvalidTransition,
                $"A request cannot move from {Label(from)} to {Label(to)}.");
        }

        if (!actors.Contains(actor))
        {
            return new TransitionResult(
                TransitionOutcome.NotPermitted,
                $"Your role cannot move a request from {Label(from)} to {Label(to)}.");
        }

        return new TransitionResult(TransitionOutcome.Allowed, null);
    }

    /// <summary>Statuses the given actor may move to from the current one (used to drive the UI).</summary>
    public static IReadOnlyList<RequestStatus> NextFor(RequestStatus from, TransitionActor actor) =>
        Table.Where(kv => kv.Key.From == from && kv.Value.Contains(actor))
             .Select(kv => kv.Key.To)
             .ToList();

    public static string Label(RequestStatus s) => s switch
    {
        RequestStatus.InProgress => "In Progress",
        RequestStatus.WaitingForApproval => "Waiting for Approval",
        RequestStatus.Reopened => "Reopened",
        _ => s.ToString()
    };
}
