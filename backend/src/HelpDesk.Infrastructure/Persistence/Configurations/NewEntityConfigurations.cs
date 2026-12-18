using HelpDesk.Domain.Entities;
using HelpDesk.Infrastructure.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace HelpDesk.Infrastructure.Persistence.Configurations;

public class AssigneeSubCategoryConfiguration : IEntityTypeConfiguration<AssigneeSubCategory>
{
    public void Configure(EntityTypeBuilder<AssigneeSubCategory> builder)
    {
        builder.ToTable("AssigneeSubCategories");
        builder.HasKey(x => new { x.UserId, x.SubCategoryId });
        builder.HasOne<SubCategory>()
            .WithMany()
            .HasForeignKey(x => x.SubCategoryId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(x => x.SubCategoryId);
    }
}

public class EmailLogConfiguration : IEntityTypeConfiguration<EmailLog>
{
    public void Configure(EntityTypeBuilder<EmailLog> builder)
    {
        builder.ToTable("EmailLogs");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.EventType).IsRequired().HasMaxLength(50);
        builder.Property(x => x.ToAddress).IsRequired().HasMaxLength(256);
        builder.Property(x => x.Subject).IsRequired().HasMaxLength(300);
        builder.Property(x => x.Error).HasMaxLength(1000);
        builder.HasIndex(x => x.HelpDeskRequestId);
    }
}

public class ApplicationUserConfiguration : IEntityTypeConfiguration<ApplicationUser>
{
    public void Configure(EntityTypeBuilder<ApplicationUser> builder)
    {
        builder.Property(x => x.FullName).IsRequired().HasMaxLength(120);
        builder.Property(x => x.Department).HasMaxLength(100);
        builder.HasIndex(x => x.ReportingManagerId);
    }
}
