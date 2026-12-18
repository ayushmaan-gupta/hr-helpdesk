using HelpDesk.Application.Rules;

namespace HelpDesk.Tests;

public class AssigneeSelectorTests
{
    private static readonly DateTimeOffset T = new(2026, 12, 1, 9, 0, 0, TimeSpan.Zero);

    [Fact]
    public void Picks_the_fewest_open_requests()
    {
        var a = Guid.NewGuid();
        var b = Guid.NewGuid();
        var chosen = AssigneeSelector.Select(new[]
        {
            new AssigneeCandidate(a, 4, T, true, true),
            new AssigneeCandidate(b, 1, T, true, true)
        });
        Assert.Equal(b, chosen);
    }

    [Fact]
    public void Ties_go_to_the_longest_idle_assignee()
    {
        var a = Guid.NewGuid();
        var b = Guid.NewGuid();
        var chosen = AssigneeSelector.Select(new[]
        {
            new AssigneeCandidate(a, 2, T.AddHours(2), true, true),
            new AssigneeCandidate(b, 2, T, true, true)
        });
        Assert.Equal(b, chosen);
    }

    [Fact]
    public void Never_assigned_beats_recently_assigned()
    {
        var a = Guid.NewGuid();
        var b = Guid.NewGuid();
        Assert.Equal(b, AssigneeSelector.Select(new[]
        {
            new AssigneeCandidate(a, 0, T, true, true),
            new AssigneeCandidate(b, 0, null, true, true)
        }));
    }

    [Fact]
    public void Skips_unavailable_and_inactive()
    {
        var chosen = AssigneeSelector.Select(new[]
        {
            new AssigneeCandidate(Guid.NewGuid(), 0, null, true, false),
            new AssigneeCandidate(Guid.NewGuid(), 0, null, false, true)
        });
        Assert.Null(chosen);
    }

    [Fact]
    public void Returns_null_when_there_are_no_candidates()
    {
        Assert.Null(AssigneeSelector.Select(Array.Empty<AssigneeCandidate>()));
    }
}
