using HelpDesk.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace HelpDesk.Infrastructure.Persistence.Configurations;

public class PriorityHistoryConfiguration
    : IEntityTypeConfiguration<PriorityHistory>
{
    public void Configure(EntityTypeBuilder<PriorityHistory> builder)
    {
        builder.ToTable("PriorityHistories");

        builder.HasKey(p => p.Id);

        builder.Property(p => p.PreviousPriority)
            .IsRequired()
            .HasConversion<int>();

        builder.Property(p => p.NewPriority)
            .IsRequired()
            .HasConversion<int>();

        builder.Property(p => p.Reason)
            .IsRequired()
            .HasMaxLength(500);

        builder.HasOne<HelpDeskRequest>()
            .WithMany()
            .HasForeignKey(p => p.HelpDeskRequestId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(p => p.HelpDeskRequestId);
        builder.HasIndex(p => p.ChangedById);
    }
}