namespace HelpDesk.Domain.Common;

public abstract class BaseEntity
{
    public Guid Id { get; protected set; } = Guid.NewGuid();

    public DateTimeOffset CreatedAtUtc { get; protected set; }
        = DateTimeOffset.UtcNow;

    public DateTimeOffset? UpdatedAtUtc { get; protected set; }

    public void UpdateTimestamp()
    {
        UpdatedAtUtc = DateTimeOffset.UtcNow;
    }

    /// <summary>Used only by the demo data seeder to spread sample records over time.</summary>
    public void OverrideCreatedAtForSeed(DateTimeOffset when) => CreatedAtUtc = when;
}
