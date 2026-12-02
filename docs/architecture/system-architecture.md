# HR HelpDesk System – System Architecture

## 1. Overview

The HR HelpDesk System is a web-based application that allows employees to raise and track HR requests. HR Assignees handle requests, HR Managers approve specific requests, and Administrators manage users, categories, assignments and system operations.

The application follows Clean Architecture principles using Angular, .NET 10 Web API and PostgreSQL.

## 2. Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | Angular | User interface and role-based screens |
| Backend | ASP.NET Core Web API (.NET 10) | REST API and request handling |
| Application | C# | Use cases and application services |
| Domain | C# | Entities and core business rules |
| Infrastructure | Entity Framework Core | Database access and external integrations |
| Database | PostgreSQL | Persistent application data |
| Authentication | ASP.NET Core Identity + JWT | Authentication and API authorization |

## 3. High-Level Architecture

```text
                 HR HELPDESK SYSTEM
                         |
                  Angular Frontend
                         |
                   HTTP / REST API
                         |
                  ASP.NET Core API
                         |
                  Application Layer
                   (Use Cases)
                         |
                    Domain Layer
                (Entities and Rules)
                         |
                 Infrastructure Layer
             (EF Core and Integrations)
                         |
                     PostgreSQL
```

## 4. Layer Responsibilities

### 4.1 Presentation Layer – Angular

- Provides login and logout functionality.
- Displays role-specific dashboards.
- Allows employees to create and track HR requests.
- Allows HR Assignees to manage assigned requests.
- Provides approval screens for HR Managers.
- Provides administrative screens.
- Uses HTTP services to communicate with the backend API.

### 4.2 API Layer – HelpDesk.Api

- Exposes REST endpoints.
- Receives and validates HTTP requests.
- Uses controllers to delegate operations to the Application layer.
- Applies authentication and authorization.
- Returns consistent HTTP responses.

Controllers must remain thin. Business logic should not be implemented directly inside controllers.

### 4.3 Application Layer – HelpDesk.Application

- Coordinates application use cases.
- Contains application services and interfaces.
- Handles request creation, assignment, approval and status updates.
- Coordinates validation and business operations.
- Defines contracts for infrastructure services.

### 4.4 Domain Layer – HelpDesk.Domain

- Contains core business entities.
- Defines domain rules and invariants.
- Represents HR requests, users, categories, approvals and other domain concepts.
- Does not depend on API, database or infrastructure implementations.

### 4.5 Infrastructure Layer – HelpDesk.Infrastructure

- Implements database access using Entity Framework Core.
- Provides PostgreSQL integration.
- Implements external service integrations such as email.
- Provides implementations of interfaces defined by the Application layer.

### 4.6 Database Layer – PostgreSQL

Stores application information, including:

- Users and roles.
- HR categories and sub-categories.
- Requests and priorities.
- Assignments.
- Approval records.
- Comments and internal notes.
- Attachments metadata.
- Request history and audit records.

## 5. Request Processing Flow

1. The user logs in through the Angular frontend.
2. Angular sends authentication credentials to the .NET API.
3. The API authenticates the user and issues a JWT.
4. The user performs an authorized action, such as creating an HR request.
5. The API receives the request and delegates processing to the Application layer.
6. Application services apply the relevant business rules.
7. Infrastructure handles database operations through Entity Framework Core.
8. PostgreSQL stores the data.
9. The API returns the result to Angular.
10. Angular updates the relevant screen.

## 6. Security and Business Rules

- Authentication uses ASP.NET Core Identity and JWT.
- Backend authorization is mandatory for protected operations.
- Accounts are locked after five consecutive failed login attempts, for a configured period.
- Passwords must be hashed and must never be logged.
- Confidential grievances have restricted visibility.
- Internal notes must not be returned to requesters.
- Invalid request status transitions must be rejected.
- Sensitive attachments must be accessible only to authorized users.
- AI suggestions require human review and must never independently approve, reject or close requests.

## 7. External Integrations

The architecture allows integration with:

- Email notification services.
- AI assistance services through replaceable backend interfaces.
- Secure file storage for request attachments.

External service failures must not interrupt the main request workflow where the project requirements specify safe fallback behaviour.

## 8. Architecture Principles

1. Separation of concerns.
2. Dependency inversion.
3. Thin API controllers.
4. Business logic separated from infrastructure.
5. Backend-enforced authorization.
6. Secure handling of confidential HR information.
7. Testable application and domain logic.
8. Consistent error handling and validation.

## 9. Conclusion

The proposed architecture provides a modular foundation for the HR HelpDesk System. It separates presentation, application logic, domain rules and infrastructure responsibilities, making the application easier to maintain, test and extend as additional HR workflows are implemented.