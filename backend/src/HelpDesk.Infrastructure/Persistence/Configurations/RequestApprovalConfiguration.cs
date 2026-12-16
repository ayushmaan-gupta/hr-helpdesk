using HelpDesk.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace HelpDesk.Infrastructure.Persistence.Configurations;

public class RequestApprovalConfiguration
    : IEntityTypeConfiguration<RequestApproval>
{
    public void Configure(EntityTypeBuilder<RequestApproval> builder)
    {
        builder.ToTable("RequestApprovals");

        builder.HasKey(a => a.Id);

        builder.Property(a => a.Status)
            .IsRequired()
            .HasConversion<int>();

        builder.Property(a => a.DecisionComment)
            .HasMaxLength(1000);

        builder.Property(a => a.ReviewedAtUtc)
            .HasColumnType("timestamp with time zone");

        builder.HasOne<HelpDeskRequest>()
            .WithMany()
            .HasForeignKey(a => a.HelpDeskRequestId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(a => a.HelpDeskRequestId);
        builder.HasIndex(a => a.RequestedById);
        builder.HasIndex(a => a.ReviewedById);
    }
}