
using HelpDesk.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace HelpDesk.Infrastructure.Persistence.Configurations;

public class RequestCommentConfiguration
    : IEntityTypeConfiguration<RequestComment>
{
    public void Configure(EntityTypeBuilder<RequestComment> builder)
    {
        builder.ToTable("RequestComments");

        builder.HasKey(c => c.Id);

        builder.Property(c => c.Content)
            .IsRequired()
            .HasMaxLength(5000);

        builder.Property(c => c.IsInternal)
            .IsRequired();

        builder.HasOne<HelpDeskRequest>()
            .WithMany()
            .HasForeignKey(c => c.HelpDeskRequestId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(c => c.HelpDeskRequestId);

        builder.HasIndex(c => c.AuthorId);
    }
}
