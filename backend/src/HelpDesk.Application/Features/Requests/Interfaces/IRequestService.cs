using HelpDesk.Application.Features.Requests.DTOs;

namespace HelpDesk.Application.Features.Requests.Interfaces;

public interface IRequestService
{
    Task<RequestResponse> CreateAsync(
        CreateRequestRequest request,
        Guid requesterId,
        AttachmentUpload? attachment,
        CancellationToken cancellationToken = default);
          Task<IReadOnlyList<RequestResponse>> GetMyRequestsAsync(
    Guid requesterId,
    CancellationToken cancellationToken = default);

Task<RequestResponse?> GetByIdAsync(
    Guid requestId,
    Guid userId,
    bool isAdmin,
    CancellationToken cancellationToken = default);

}