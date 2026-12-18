using HelpDesk.Application.Rules;

namespace HelpDesk.Tests;

public class WorkingDayCalculatorTests
{
    private static DateTimeOffset Utc(int y, int m, int d) => new(y, m, d, 10, 0, 0, TimeSpan.Zero);

    [Fact]
    public void Friday_plus_one_working_day_is_monday()
    {
        var due = new WorkingDayCalculator().AddWorkingDays(Utc(2026, 12, 18), 1);
        Assert.Equal(DayOfWeek.Monday, due.DayOfWeek);
        Assert.Equal(21, due.Day);
    }

    [Fact]
    public void Five_working_days_from_monday_is_next_monday()
    {
        var due = new WorkingDayCalculator().AddWorkingDays(Utc(2026, 12, 14), 5);
        Assert.Equal(new DateOnly(2026, 12, 21), DateOnly.FromDateTime(due.UtcDateTime));
    }

    [Fact]
    public void Holidays_are_skipped()
    {
        var calc = new WorkingDayCalculator(new[] { new DateOnly(2026, 12, 25) });
        var due = calc.AddWorkingDays(Utc(2026, 12, 24), 1);
        Assert.Equal(new DateOnly(2026, 12, 28), DateOnly.FromDateTime(due.UtcDateTime));
    }

    [Fact]
    public void Zero_days_returns_the_start()
    {
        var start = Utc(2026, 12, 19); // Saturday
        Assert.Equal(start, new WorkingDayCalculator().AddWorkingDays(start, 0));
    }

    [Fact]
    public void Working_days_until_ignores_weekends()
    {
        var calc = new WorkingDayCalculator();
        Assert.Equal(1, calc.WorkingDaysUntil(Utc(2026, 12, 18), Utc(2026, 12, 21)));
        Assert.Equal(-1, calc.WorkingDaysUntil(Utc(2026, 12, 21), Utc(2026, 12, 18)));
        Assert.Equal(0, calc.WorkingDaysUntil(Utc(2026, 12, 21), Utc(2026, 12, 21)));
    }

    [Fact]
    public void Overdue_only_when_late_and_unresolved()
    {
        var calc = new WorkingDayCalculator();
        var due = Utc(2026, 12, 18);
        Assert.True(calc.IsOverdue(due, Utc(2026, 12, 21), false));
        Assert.False(calc.IsOverdue(due, Utc(2026, 12, 21), true));
        Assert.False(calc.IsOverdue(due, Utc(2026, 12, 17), false));
        Assert.False(calc.IsOverdue(null, Utc(2026, 12, 21), false));
    }
}
