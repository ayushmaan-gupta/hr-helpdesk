using HelpDesk.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace HelpDesk.Infrastructure.Persistence.Configurations;

public class AssignmentHistoryConfiguration
    : IEntityTypeConfiguration<AssignmentHistory>
{
    public void Configure(EntityTypeBuilder<AssignmentHistory> builder)
    {
        builder.ToTable("AssignmentHistories");

        builder.HasKey(a => a.Id);

        builder.Property(a => a.Reason)
            .HasMaxLength(500);

        builder.Property(a => a.IsAutomaticAssignment)
            .IsRequired();

        builder.HasOne<HelpDeskRequest>()
            .WithMany()
            .HasForeignKey(a => a.HelpDeskRequestId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(a => a.HelpDeskRequestId);
        builder.HasIndex(a => a.NewAssigneeId);
        builder.HasIndex(a => a.AssignedById);
    }
}