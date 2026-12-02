# HR HelpDesk – API Design

## 1. Overview

The HR HelpDesk backend exposes RESTful APIs that allow the Angular frontend to communicate with the .NET application.

**Base URL:** `/api`

**API Version:** v1

**Backend:** ASP.NET Core Web API  
**Frontend:** Angular  
**Database:** PostgreSQL  
**Authentication:** ASP.NET Core Identity with JWT

All APIs use JSON for request and response bodies unless the endpoint handles file uploads.

## 2. Authentication and Authorization

Authentication is handled using ASP.NET Core Identity and JWT.

### Authentication Endpoints

| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | `/api/auth/login` | Authenticate user and return JWT | Public |
| POST | `/api/auth/logout` | Logout and clear client-side session | Authenticated |
| GET | `/api/auth/me` | Get current user's profile and role | Authenticated |

### Authentication Rules

- Passwords must be securely hashed using ASP.NET Core Identity.
- JWTs must have an expiry.
- Accounts are locked after five consecutive failed login attempts.
- Login requests must be rate-limited.
- Invalid credentials return a generic error message.
- Protected endpoints require a valid JWT.
- Access is enforced on the server according to the user's role.

### Application Roles

- Requester
- Assignee
- Admin
- HR Manager

The HR Manager has access to approval-related operations.

## 3. User Management APIs

These endpoints allow Admins to manage application users.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/users` | Get users with pagination and filters |
| GET | `/api/users/{id}` | Get user details |
| POST | `/api/users` | Create a user |
| PUT | `/api/users/{id}` | Update user details |
| PATCH | `/api/users/{id}/deactivate` | Deactivate a user |
| PATCH | `/api/users/{id}/availability` | Update assignee availability |

**Access:** Admin only.

A user has one primary application role. User records must retain their history when deactivated.

## 4. Sub-category Management APIs

Admins manage HR sub-categories and their configuration.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/subcategories` | Get active sub-categories |
| GET | `/api/subcategories/{id}` | Get sub-category details |
| POST | `/api/subcategories` | Create a sub-category |
| PUT | `/api/subcategories/{id}` | Update a sub-category |
| PATCH | `/api/subcategories/{id}/deactivate` | Deactivate a sub-category |

Each sub-category contains:

- Name and description
- Default priority
- Approval requirement
- Confidentiality flag
- Attachment requirement
- SLA in working days

## 5. Request Management APIs

These APIs handle the main HR HelpDesk request workflow.

### Request Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/requests` | Create a new request |
| GET | `/api/requests` | Get requests accessible to the current user |
| GET | `/api/requests/{id}` | Get request details |
| GET | `/api/requests/{id}/history` | Get request history |
| GET | `/api/requests/my` | Get requests created by the requester |
| GET | `/api/requests/assigned` | Get requests assigned to the current assignee |

### Request Creation

A request contains:

- Title
- Description
- Sub-category ID
- Priority
- Relevant category-specific details
- Supporting attachments, where required

The backend generates a unique reference number, assigns the initial status and stores the creation timestamp in UTC.

The priority is automatically taken from the selected sub-category and must satisfy applicable category rules.

### Request Listing

The request listing API supports:

- Pagination
- Status filtering
- Sub-category filtering
- Priority filtering
- Date-range filtering
- Reference number and keyword search
- Sorting

The backend must enforce role-based visibility and must not rely on frontend filtering for security.

## 6. Priority Management APIs

| Method | Endpoint | Description |
|---|---|---|
| PATCH | `/api/requests/{id}/priority` | Change request priority |

Only Assignees and Admins can change priority.

A priority change requires a reason and records:

- Previous priority
- New priority
- User who made the change
- UTC timestamp
- Reason

The backend must prevent priority changes that violate mandatory category rules.

## 7. Status and Workflow APIs

| Method | Endpoint | Description |
|---|---|---|
| PATCH | `/api/requests/{id}/status` | Update request status |
| POST | `/api/requests/{id}/reopen` | Reopen a resolved request |

### Supported Status Flow

New → In Progress → Blocked / Waiting for Approval → In Progress → Resolved → Reopen → In Progress

The backend validates every transition.

- Only Assignees or Admins can set In Progress, Blocked or Resolved.
- Requesters can reopen their own resolved requests.
- A reopen action requires a reason.
- Invalid status transitions return HTTP 409.
- Every status change is recorded in request history.

## 8. Assignment APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/assignments/unassigned` | Get unassigned requests |
| POST | `/api/requests/{id}/assign` | Assign or reassign a request |
| GET | `/api/requests/{id}/assignments` | Get assignment history |

**Access:** Admin only, except system-managed automatic assignment.

Automatic assignment selects an available assignee mapped to the relevant sub-category who has the fewest open requests.

If no assignee is available, the request remains New and the Admin is notified.

## 9. Approval Management APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/approvals/pending` | Get pending approvals |
| POST | `/api/approvals/{id}/approve` | Approve a request |
| POST | `/api/approvals/{id}/reject` | Reject a request |

**Access:** HR Manager and Admin.

Employment Letter requests enter Waiting for Approval automatically.

On approval:
- The decision is recorded.
- The request is assigned automatically.
- The status changes to In Progress.

On rejection:
- The reason is recorded.
- The requester is notified.
- The request does not proceed.

A requester cannot approve their own request.

## 10. Comments APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/requests/{id}/comments` | Get permitted comments |
| POST | `/api/requests/{id}/comments` | Add a comment |

Comments contain the author, role and UTC timestamp.

Internal notes are visible only to Assignees and Admins. They must never be included in requester API responses.

## 11. Attachment APIs

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/requests/{id}/attachments` | Upload an attachment |
| GET | `/api/requests/{id}/attachments` | List permitted attachments |
| GET | `/api/attachments/{id}/download` | Download an attachment |

File uploads must validate file type and size on both client and server.

Allowed formats:
- PDF
- PNG
- JPG
- DOCX

Files must be stored outside the web root with randomly generated filenames.

Downloads must pass server-side authorization checks. Confidential attachments follow the grievance visibility rules.

## 12. AI Assistance APIs

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/requests/{id}/ai/draft-letter` | Generate an employment letter draft |
| POST | `/api/requests/{id}/ai/suggest-priority` | Suggest a priority |

AI operations are available only to authorized users.

The backend uses a replaceable `IAiAssistantService`.

- Confidential grievance data must never reach the AI service.
- Only the minimum required information is sent.
- AI-generated output must be validated and reviewed by a human.
- AI must never change request status or close a request.
- A timeout of approximately 8–10 seconds is applied.
- If AI fails, a template-based fallback is returned.

## 13. Admin Dashboard and Reports APIs

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/admin/dashboard` | Get dashboard summary |
| GET | `/api/admin/reports/volume` | Get request volume reports |
| GET | `/api/admin/reports/workload` | Get assignee workload |
| GET | `/api/admin/activity` | Get recent activity |

**Access:** Admin only.

Dashboard information includes:

- Unassigned requests
- Pending approvals
- Overdue requests
- Unresolved requests
- Resolved requests

Grievance reports must expose counts only, never confidential request content.

## 14. Standard API Response Format

Successful responses return the appropriate HTTP status code and JSON data.

Example:

```json
{
  "success": true,
  "message": "Request created successfully.",
  "data": {
    "id": "request-id",
    "referenceNumber": "HR-2026-0001",
    "status": "New",
    "priority": "Medium"
  }
}
```

## 15. Standard Error Response

All API errors follow a consistent response structure.

Example:

```json
{
  "success": false,
  "message": "Validation failed.",
  "errors": {
    "title": [
      "Title is required."
    ]
  }
}
```

### Common HTTP Status Codes

| Status Code | Meaning |
|---|---|
| 200 | Successful request |
| 201 | Resource created |
| 204 | Successful request with no response body |
| 400 | Invalid request or validation failure |
| 401 | Authentication required |
| 403 | Authenticated but not authorized |
| 404 | Resource not found or not visible to the user |
| 409 | Conflict or invalid state transition |
| 500 | Internal server error |

Stack traces and sensitive internal information must never be returned to clients.

## 16. API Development Guidelines

- Controllers must remain thin and delegate business logic to services.
- Use DTOs for all API inputs and outputs.
- Use FluentValidation for server-side validation.
- Apply authorization checks on every protected operation.
- Use asynchronous methods and cancellation tokens.
- Store timestamps in UTC using DateTimeOffset.
- Use structured logging through ILogger.
- Never log passwords, JWTs or confidential grievance content.
- Document endpoints using Swagger/OpenAPI.
- Keep API contracts consistent and suitable for Angular typed models.

## 17. Conclusion

This API design establishes the communication structure between the Angular frontend and the .NET backend.

It separates authentication, user management, request handling, workflow, approvals, assignments, attachments, AI assistance and administration into logical API groups.

The design supports the HR HelpDesk requirements while maintaining security, validation, maintainability and a clear separation of responsibilities.