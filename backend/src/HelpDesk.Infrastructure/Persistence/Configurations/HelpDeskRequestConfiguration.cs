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

        builder.Property(r => r.IsConfidential)
            .IsRequired();

        builder.Property(r => r.DueAtUtc)
            .HasColumnType("timestamp with time zone");

        // Employment Letter fields
        builder.Property(r => r.LetterType)
            .HasMaxLength(100);

        builder.Property(r => r.LetterPurpose)
            .HasMaxLength(500);

        builder.Property(r => r.LetterAddressee)
            .HasMaxLength(200);

        // Employee Record Update fields
        builder.Property(r => r.ChangedField)
            .HasMaxLength(100);

        builder.Property(r => r.OldValue)
            .HasMaxLength(1000);

        builder.Property(r => r.NewValue)
            .HasMaxLength(1000);

        // Leave and Attendance Correction fields
        builder.Property(r => r.CorrectionDate)
            .HasColumnType("date");

        builder.Property(r => r.InternalSystemReference)
            .HasMaxLength(100);

        builder.HasOne(r => r.SubCategory)
            .WithMany()
            .HasForeignKey(r => r.SubCategoryId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(r => r.RequesterId);

        builder.HasIndex(r => r.AssigneeId);

        builder.HasIndex(r => new { r.Status, r.Priority });
    }
}