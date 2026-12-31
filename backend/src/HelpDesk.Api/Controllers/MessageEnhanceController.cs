using System.Net;
using System.Security.Claims;
using System.Text.RegularExpressions;
using HelpDesk.Api.Infrastructure;
using HelpDesk.Api.Services;
using HelpDesk.Application.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace HelpDesk.Api.Controllers;

[ApiController]
[Route("api/messages")]
[Authorize(Roles = $"{Roles.Requester},{Roles.Assignee}")]
public sealed class MessageEnhanceController : ControllerBase
{
    private static readonly HashSet<string> Tones = ["formal", "detailed", "concise", "empathetic"];
    private static readonly Regex HtmlTags = new("<[^>]*>", RegexOptions.Compiled, TimeSpan.FromMilliseconds(100));
    private readonly MessageEnhancementService _enhancer;

    public MessageEnhanceController(MessageEnhancementService enhancer) => _enhancer = enhancer;

    [HttpPost("enhance")]
    [EnableRateLimiting("message-enhance")]
    [RequestSizeLimit(16 * 1024)]
    public async Task<IActionResult> Enhance([FromBody] EnhanceMessageRequest? input, [FromQuery] bool skipCache, CancellationToken ct)
    {
        if (input is null)
            return BadRequest(Error("invalid_request", "Provide a draft, role, tone, and ticket context."));

        var role = User.FindFirst("role")?.Value ?? User.FindFirst(ClaimTypes.Role)?.Value;
        var expectedRole = role == Roles.Requester ? "employee" : role == Roles.Assignee ? "assignee" : null;
        if (expectedRole is null || !string.Equals(input.Role, expectedRole, StringComparison.OrdinalIgnoreCase))
            return BadRequest(Error("invalid_role", "The requested writing role does not match your account."));

        var tone = input.Tone?.Trim().ToLowerInvariant();
        if (tone is null || !Tones.Contains(tone) || tone == "empathetic" && expectedRole != "assignee")
            return BadRequest(Error("invalid_tone", "Choose a tone available for your role."));

        var draft = Clean(input.Draft);
        if (draft.Length < 8 || draft.Length > 2000 || IsGibberish(draft))
            return BadRequest(Error("invalid_draft", "Write a clear message between 8 and 2000 characters."));

        var context = new EnhanceTicketContext(
            CleanContext(input.TicketContext?.ReferenceId, 80),
            CleanContext(input.TicketContext?.Title, 200),
            CleanContext(input.TicketContext?.Status, 60),
            CleanContext(input.TicketContext?.LastMessage, 300));

        try
        {
            var result = await _enhancer.EnhanceAsync(draft, expectedRole, tone, context, skipCache, ct);
            return Ok(result);
        }
        catch (TimeoutException)
        {
            return StatusCode(StatusCodes.Status504GatewayTimeout, Error("enhancement_timeout", "Writing assistance timed out. Please try again.", StatusCodes.Status504GatewayTimeout));
        }
        catch (HttpRequestException)
        {
            return StatusCode(StatusCodes.Status502BadGateway, Error("enhancement_unavailable", "Writing assistance is temporarily unavailable.", StatusCodes.Status502BadGateway));
        }
        catch (InvalidOperationException)
        {
            return StatusCode(StatusCodes.Status502BadGateway, Error("enhancement_unavailable", "Writing assistance returned an invalid response.", StatusCodes.Status502BadGateway));
        }
    }

    private ApiError Error(string code, string message, int status = StatusCodes.Status400BadRequest) =>
        new(status, code, message, null, HttpContext.TraceIdentifier);

    private static string Clean(string? value)
    {
        var text = HtmlTags.Replace(WebUtility.HtmlDecode(HtmlTags.Replace(value ?? string.Empty, " ")), " ");
        return new string(text.Select(c => char.IsControl(c) && c is not '\n' and not '\r' and not '\t' ? ' ' : c).ToArray()).Trim();
    }

    private static string CleanContext(string? value, int maxLength)
    {
        var text = Clean(value);
        return text.Length <= maxLength ? text : text[..maxLength];
    }

    private static bool IsGibberish(string text)
    {
        var letters = text.Count(char.IsLetter);
        if (letters < 3) return true;
        var distinct = text.Where(char.IsLetterOrDigit).Select(char.ToLowerInvariant).Distinct().Count();
        return distinct < 3 || text.All(c => !char.IsLetter(c) && !char.IsDigit(c));
    }
}

public sealed record EnhanceMessageRequest(
    string? Draft,
    string? Role,
    string? Tone,
    EnhanceTicketContext? TicketContext);

public sealed record EnhanceTicketContext(
    string? ReferenceId,
    string? Title,
    string? Status,
    string? LastMessage);
