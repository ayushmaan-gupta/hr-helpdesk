namespace HelpDesk.Application.Rules;

/// <summary>Counts SLA time in working days: Saturdays, Sundays and configured holidays are skipped.</summary>
public sealed class WorkingDayCalculator
{
    private readonly HashSet<DateOnly> _holidays;

    public WorkingDayCalculator(IEnumerable<DateOnly>? holidays = null)
    {
        _holidays = holidays is null ? [] : new HashSet<DateOnly>(holidays);
    }

    public bool IsWorkingDay(DateOnly date) =>
        date.DayOfWeek != DayOfWeek.Saturday
        && date.DayOfWeek != DayOfWeek.Sunday
        && !_holidays.Contains(date);

    /// <summary>Adds working days to a UTC timestamp. The time of day is kept.</summary>
    public DateTimeOffset AddWorkingDays(DateTimeOffset startUtc, int workingDays)
    {
        if (workingDays < 0) throw new ArgumentOutOfRangeException(nameof(workingDays));

        var current = startUtc.UtcDateTime;
        var remaining = workingDays;

        while (remaining > 0)
        {
            current = current.AddDays(1);
            if (IsWorkingDay(DateOnly.FromDateTime(current)))
                remaining--;
        }

        return new DateTimeOffset(current, TimeSpan.Zero);
    }

    /// <summary>Working days left until the due date (0 on the due day, negative when late).</summary>
    public int WorkingDaysUntil(DateTimeOffset nowUtc, DateTimeOffset dueUtc)
    {
        var from = DateOnly.FromDateTime(nowUtc.UtcDateTime);
        var to = DateOnly.FromDateTime(dueUtc.UtcDateTime);
        if (from == to) return 0;

        var sign = to > from ? 1 : -1;
        var (start, end) = sign == 1 ? (from, to) : (to, from);

        var count = 0;
        for (var d = start.AddDays(1); d <= end; d = d.AddDays(1))
        {
            if (IsWorkingDay(d)) count++;
        }

        return sign * count;
    }

    public bool IsOverdue(DateTimeOffset? dueUtc, DateTimeOffset nowUtc, bool isResolved) =>
        !isResolved && dueUtc.HasValue && nowUtc > dueUtc.Value;
}
