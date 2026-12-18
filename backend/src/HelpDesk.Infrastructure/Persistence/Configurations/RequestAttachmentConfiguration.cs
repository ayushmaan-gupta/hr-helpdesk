
using HelpDesk.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace HelpDesk.Infrastructure.Persistence.Configurations;

public class RequestAttachmentConfiguration
    : IEntityTypeConfiguration<RequestAttachment>
{
    public void Configure(EntityTypeBuilder<RequestAttachment> builder)
    {
        builder.ToTable("RequestAttachments", table =>
{
    table.HasCheckConstraint(
        "CK_RequestAttachments_FileSize_Positive",
        "\"FileSizeInBytes\" > 0"
    );
});

        builder.HasKey(a => a.Id);

        builder.Property(a => a.FileName)
            .IsRequired()
            .HasMaxLength(255);

        builder.Property(a => a.StoragePath)
            .IsRequired()
            .HasMaxLength(1000);

        builder.Property(a => a.ContentType)
            .IsRequired()
            .HasMaxLength(150);

        builder.Property(a => a.FileSizeInBytes)
            .IsRequired();

        builder.Property(a => a.IsOutput)
            .IsRequired();

        builder.HasOne<HelpDeskRequest>()
            .WithMany()
            .HasForeignKey(a => a.HelpDeskRequestId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(a => a.HelpDeskRequestId);

        builder.HasIndex(a => a.UploadedById);
    }
}
