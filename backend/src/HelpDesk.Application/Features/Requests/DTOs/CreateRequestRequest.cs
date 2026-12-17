namespace HelpDesk.Application.Features.Requests.DTOs;

public class CreateRequestRequest
{
    public string Title { get; set; } = string.Empty;

    public string Description { get; set; } = string.Empty;

    public Guid SubCategoryId { get; set; }

    // Employment Letter details
    public string? LetterType { get; set; }

    public string? LetterPurpose { get; set; }

    public string? LetterAddressee { get; set; }

    // Employee Record Update details
    public string? ChangedField { get; set; }

    public string? OldValue { get; set; }

    public string? NewValue { get; set; }

    // Leave and Attendance Correction details
    public DateOnly? CorrectionDate { get; set; }

    public string? InternalSystemReference { get; set; }

    // Required acknowledgement for confidential grievances
    public bool ConfidentialityAcknowledged { get; set; }
}