
using HelpDesk.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace HelpDesk.Infrastructure.Persistence.Configurations;

public class SubCategoryConfiguration
    : IEntityTypeConfiguration<SubCategory>
{
    public void Configure(EntityTypeBuilder<SubCategory> builder)
    {
        builder.ToTable("SubCategories", table =>
{
    table.HasCheckConstraint(
        "CK_SubCategories_SlaWorkingDays_Positive",
        "\"SlaWorkingDays\" > 0"
    );
});

        builder.HasKey(sc => sc.Id);

        builder.Property(sc => sc.Name)
            .IsRequired()
            .HasMaxLength(100);

        builder.Property(sc => sc.Description)
            .HasMaxLength(500);

        builder.Property(sc => sc.DefaultPriority)
            .IsRequired()
            .HasConversion<int>();

        builder.Property(sc => sc.SlaWorkingDays)
            .IsRequired();

        builder.Property(sc => sc.RequiresApproval)
            .IsRequired();

        builder.Property(sc => sc.IsConfidential)
            .IsRequired();

        builder.Property(sc => sc.RequiresAttachment)
            .IsRequired();

        builder.Property(sc => sc.FormType)
            .IsRequired()
            .HasConversion<int>();

        builder.Property(sc => sc.IsActive)
            .IsRequired();

        builder.HasOne(sc => sc.Category)
            .WithMany()
            .HasForeignKey(sc => sc.CategoryId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(sc => new { sc.CategoryId, sc.Name })
            .IsUnique();
    }
}
