using HelpDesk.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace HelpDesk.Infrastructure.Persistence.Configurations;

public class StatusHistoryConfiguration
    : IEntityTypeConfiguration<StatusHistory>
{
    public void Configure(EntityTypeBuilder<StatusHistory> builder)
    {
        builder.ToTable("StatusHistories");

        builder.HasKey(s => s.Id);

        builder.Property(s => s.PreviousStatus)
            .IsRequired()
            .HasConversion<int>();

        builder.Property(s => s.NewStatus)
            .IsRequired()
            .HasConversion<int>();

        builder.Property(s => s.Reason)
            .HasMaxLength(500);

        builder.HasOne<HelpDeskRequest>()
            .WithMany()
            .HasForeignKey(s => s.HelpDeskRequestId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(s => s.HelpDeskRequestId);
        builder.HasIndex(s => s.ChangedById);
    }
}