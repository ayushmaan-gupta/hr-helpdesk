namespace HelpDesk.Application.Rules;

/// <summary>Plain template used as the draft when AI is unavailable (and as the shape AI output follows).</summary>
public static class LetterTemplate
{
    public static string Build(string employeeName, string letterType, string purpose, string addressedTo, DateOnly date)
    {
        var to = string.IsNullOrWhiteSpace(addressedTo) ? "To whom it may concern" : addressedTo.Trim();
        var kind = string.IsNullOrWhiteSpace(letterType) ? "employment" : letterType.Trim().ToLowerInvariant();

        return
$@"{date:dd MMMM yyyy}

{to}

Subject: {Capitalise(kind)} letter for {employeeName}

This is to certify that {employeeName} is currently employed with the company. This {kind} letter is being issued at the employee's request for the following purpose: {purpose.Trim()}.

The information in this letter is accurate as of the date above. Please contact the HR department for any further verification.

Sincerely,
Human Resources";
    }

    private static string Capitalise(string s) => s.Length == 0 ? s : char.ToUpperInvariant(s[0]) + s[1..];
}
