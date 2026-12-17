using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace HelpDesk.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddRequestCreationFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ChangedField",
                table: "HelpDeskRequests",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "CorrectionDate",
                table: "HelpDeskRequests",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "InternalSystemReference",
                table: "HelpDeskRequests",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "LetterAddressee",
                table: "HelpDeskRequests",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "LetterPurpose",
                table: "HelpDeskRequests",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "LetterType",
                table: "HelpDeskRequests",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "NewValue",
                table: "HelpDeskRequests",
                type: "character varying(1000)",
                maxLength: 1000,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "OldValue",
                table: "HelpDeskRequests",
                type: "character varying(1000)",
                maxLength: 1000,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ChangedField",
                table: "HelpDeskRequests");

            migrationBuilder.DropColumn(
                name: "CorrectionDate",
                table: "HelpDeskRequests");

            migrationBuilder.DropColumn(
                name: "InternalSystemReference",
                table: "HelpDeskRequests");

            migrationBuilder.DropColumn(
                name: "LetterAddressee",
                table: "HelpDeskRequests");

            migrationBuilder.DropColumn(
                name: "LetterPurpose",
                table: "HelpDeskRequests");

            migrationBuilder.DropColumn(
                name: "LetterType",
                table: "HelpDeskRequests");

            migrationBuilder.DropColumn(
                name: "NewValue",
                table: "HelpDeskRequests");

            migrationBuilder.DropColumn(
                name: "OldValue",
                table: "HelpDeskRequests");
        }
    }
}
