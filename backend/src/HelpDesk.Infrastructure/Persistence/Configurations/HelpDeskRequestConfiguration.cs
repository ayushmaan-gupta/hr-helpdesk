
using HelpDesk.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace HelpDesk.Infrastructure.Persistence.Configurations;

public class HelpDeskRequestConfiguration
    : IEntityTypeConfiguration<HelpDeskRequest>
{
    public void Configure(EntityTypeBuilder<HelpDeskRequest> builder)
    {
        builder.ToTable("HelpDeskRequests");

        builder.HasKey(r => r.Id);

        builder.Property(r => r.ReferenceNumber)
            .IsRequired()
            .HasMaxLength(30);

        builder.HasIndex(r => r.ReferenceNumber)
            .IsUnique();

        builder.Property(r => r.Title)
            .IsRequired()
            .HasMaxLength(200);

        builder.Property(r => r.Description)
            .IsRequired()
            .HasMaxLength(5000);

        builder.Property(r => r.Status)
            .IsRequired()
            .HasConversion<int>();

        builder.Property(r => r.Priority)
            .IsRequired()
            .HasConversion<int>();

        builder.Property(r => r.DetailsJson)
            .HasColumnType("jsonb");

        builder.Property(r => r.ResolvedAtUtc)
            .HasColumnType("timestamp with time zone");

        builder.Property(r => r.IsConfidential)
            .IsRequired();

        builder.Property(r => r.DueAtUtc)
            .HasColumnType("timestamp with time zone");

        builder.HasOne(r => r.SubCategory)
            .WithMany()
            .HasForeignKey(r => r.SubCategoryId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(r => r.RequesterId);

        builder.HasIndex(r => r.AssigneeId);

        builder.HasIndex(r => new { r.Status, r.Priority });
    }
}
