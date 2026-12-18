using HelpDesk.Application.Common;

namespace HelpDesk.Application.Rules;

/// <summary>Hard stop so confidential grievance data can never reach the AI provider.</summary>
public static class ConfidentialityGuard
{
    public static void EnsureAiAllowed(bool isConfidential)
    {
        if (isConfidential)
            throw new ForbiddenException("AI assistance is disabled for confidential requests.");
    }
}
