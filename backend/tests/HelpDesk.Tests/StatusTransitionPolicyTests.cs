using HelpDesk.Application.Rules;
using HelpDesk.Domain.Enums;

namespace HelpDesk.Tests;

public class StatusTransitionPolicyTests
{
    [Theory]
    [InlineData(RequestStatus.New, RequestStatus.InProgress, TransitionActor.Assignee)]
    [InlineData(RequestStatus.New, RequestStatus.WaitingForApproval, TransitionActor.System)]
    [InlineData(RequestStatus.InProgress, RequestStatus.Blocked, TransitionActor.Assignee)]
    [InlineData(RequestStatus.Blocked, RequestStatus.InProgress, TransitionActor.Admin)]
    [InlineData(RequestStatus.InProgress, RequestStatus.Resolved, TransitionActor.Assignee)]
    [InlineData(RequestStatus.Resolved, RequestStatus.Reopened, TransitionActor.Requester)]
    [InlineData(RequestStatus.Reopened, RequestStatus.InProgress, TransitionActor.System)]
    [InlineData(RequestStatus.WaitingForApproval, RequestStatus.InProgress, TransitionActor.System)]
    public void Allowed_transitions_pass(RequestStatus from, RequestStatus to, TransitionActor actor)
    {
        Assert.True(StatusTransitionPolicy.Evaluate(from, to, actor).IsAllowed);
    }

    [Theory]
    [InlineData(RequestStatus.New, RequestStatus.Resolved)]
    [InlineData(RequestStatus.New, RequestStatus.Blocked)]
    [InlineData(RequestStatus.Resolved, RequestStatus.InProgress)]
    [InlineData(RequestStatus.Blocked, RequestStatus.Resolved)]
    [InlineData(RequestStatus.InProgress, RequestStatus.Reopened)]
    [InlineData(RequestStatus.InProgress, RequestStatus.New)]
    public void Invalid_transitions_are_rejected_as_conflicts(RequestStatus from, RequestStatus to)
    {
        var result = StatusTransitionPolicy.Evaluate(from, to, TransitionActor.Admin);
        Assert.Equal(TransitionOutcome.InvalidTransition, result.Outcome);
        Assert.False(string.IsNullOrWhiteSpace(result.Message));
    }

    [Fact]
    public void Requester_cannot_resolve()
    {
        var result = StatusTransitionPolicy.Evaluate(RequestStatus.InProgress, RequestStatus.Resolved, TransitionActor.Requester);
        Assert.Equal(TransitionOutcome.NotPermitted, result.Outcome);
    }

    [Fact]
    public void Assignee_cannot_reopen()
    {
        var result = StatusTransitionPolicy.Evaluate(RequestStatus.Resolved, RequestStatus.Reopened, TransitionActor.Assignee);
        Assert.Equal(TransitionOutcome.NotPermitted, result.Outcome);
    }

    [Fact]
    public void NextFor_lists_only_moves_the_actor_may_make()
    {
        var next = StatusTransitionPolicy.NextFor(RequestStatus.InProgress, TransitionActor.Assignee);
        Assert.Contains(RequestStatus.Blocked, next);
        Assert.Contains(RequestStatus.Resolved, next);
        Assert.DoesNotContain(RequestStatus.Reopened, next);
    }
}
