using HelpDesk.Application.Common;
using HelpDesk.Application.Rules;
using HelpDesk.Domain.Enums;

namespace HelpDesk.Tests;

public class RequestDetailsRulesTests
{
    private static readonly DateOnly Today = new(2026, 12, 17);

    [Fact]
    public void Letter_requires_type_purpose_and_addressee()
    {
        var ex = Assert.Throws<RequestValidationException>(
            () => RequestDetailsRules.Validate(FormType.EmploymentLetter, new Dictionary<string, string>(), Today));
        Assert.Contains("details.letterType", ex.Errors.Keys);
        Assert.Contains("details.purpose", ex.Errors.Keys);
        Assert.Contains("details.addressedTo", ex.Errors.Keys);
    }

    [Fact]
    public void Unknown_keys_are_dropped()
    {
        var result = RequestDetailsRules.Validate(FormType.EmploymentLetter, new Dictionary<string, string>
        {
            ["letterType"] = "Salary", ["purpose"] = "Loan", ["addressedTo"] = "Bank", ["isAdmin"] = "true"
        }, Today);
        Assert.False(result.ContainsKey("isAdmin"));
        Assert.Equal(3, result.Count);
    }

    [Fact]
    public void Attendance_date_cannot_be_in_the_future()
    {
        var ex = Assert.Throws<RequestValidationException>(() => RequestDetailsRules.Validate(
            FormType.AttendanceCorrection,
            new Dictionary<string, string> { ["date"] = "2026-12-20", ["reference"] = "ATT-1234" }, Today));
        Assert.Contains("details.date", ex.Errors.Keys);
    }

    [Fact]
    public void Attendance_reference_must_look_valid()
    {
        var ex = Assert.Throws<RequestValidationException>(() => RequestDetailsRules.Validate(
            FormType.AttendanceCorrection,
            new Dictionary<string, string> { ["date"] = "2026-11-12", ["reference"] = "??" }, Today));
        Assert.Contains("details.reference", ex.Errors.Keys);
    }

    [Fact]
    public void Valid_attendance_correction_passes()
    {
        var result = RequestDetailsRules.Validate(
            FormType.AttendanceCorrection,
            new Dictionary<string, string> { ["date"] = "2026-11-12", ["reference"] = "ATT-48213" }, Today);
        Assert.Equal("ATT-48213", result["reference"]);
    }

    [Fact]
    public void Record_update_captures_old_and_new_value()
    {
        var result = RequestDetailsRules.Validate(
            FormType.RecordUpdate,
            new Dictionary<string, string> { ["field"] = "Address", ["oldValue"] = "A", ["newValue"] = "B" }, Today);
        Assert.Equal("B", result["newValue"]);
    }

    [Fact]
    public void Generic_form_accepts_no_details()
    {
        Assert.Empty(RequestDetailsRules.Validate(FormType.Generic, null, Today));
    }
}

public class AttachmentRulesTests
{
    private static readonly byte[] Pdf = [0x25, 0x50, 0x44, 0x46, 0x2D, 0x31];
    private const long Max = 5 * 1024 * 1024;

    [Fact]
    public void Valid_pdf_is_accepted()
    {
        Assert.Null(AttachmentRules.Validate("letter.pdf", 1000, Pdf, Max));
    }

    [Fact]
    public void Wrong_extension_is_rejected()
    {
        Assert.NotNull(AttachmentRules.Validate("run.exe", 1000, Pdf, Max));
    }

    [Fact]
    public void Content_that_does_not_match_the_extension_is_rejected()
    {
        Assert.NotNull(AttachmentRules.Validate("fake.png", 1000, Pdf, Max));
    }

    [Fact]
    public void Too_large_and_empty_files_are_rejected()
    {
        Assert.NotNull(AttachmentRules.Validate("big.pdf", Max + 1, Pdf, Max));
        Assert.NotNull(AttachmentRules.Validate("empty.pdf", 0, Pdf, Max));
    }

    [Fact]
    public void File_names_are_sanitised()
    {
        Assert.Equal("passwd", AttachmentRules.SafeFileName("../../etc/passwd"));
    }
}
