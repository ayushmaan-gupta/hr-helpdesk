# HR HelpDesk

A ticket system where employees raise HR requests (letters, benefits, records, private matters) and HR assignees resolve them.
ASP.NET Core 10 (Clean Architecture) + PostgreSQL + Angular 22.

| Role | Lands on | Can do |
|---|---|---|
| Requester | My requests | Raise requests, reply, upload proof, reopen resolved requests |
| Assignee | Assigned to me | Work the queue, change status and priority (with reason), internal notes, upload the finished letter, AI draft |
| Manager | Pending approvals | Approve or reject letters and certificates (never their own) |
| Admin | Dashboard | Users, roles, request types, assignments, monitoring, reports, activity log |

## Quick start (Docker)

```bash
cp .env.example .env        # then set JWT_SECRET_KEY:  openssl rand -base64 48
docker compose up --build
```

| What | URL |
|---|---|
| App | http://localhost:4200 |
| API + Swagger | http://localhost:5163/swagger |
| Test mail inbox (smtp4dev) | http://localhost:5080 |

Fresh clone? The first start creates the schema and seeds users, the 7 HR request types and demo requests.
If you ran an older version of this project against the same Postgres volume, reset it once: `docker compose down -v`.

### Demo accounts (password `Welcome@123`)

| Email | Role |
|---|---|
| ayushman@helpdesk.local, ananya@helpdesk.local | Requester |
| priya@helpdesk.local, rohan@helpdesk.local | Assignee |
| hrmanager@helpdesk.local | Manager |
| admin@helpdesk.local | Admin |

The login page has one-click buttons for these. Turn them off with `SHOW_DEMO_ACCOUNTS = false` in `frontend/src/app/core/config.ts`.

## Run without Docker

```bash
docker compose up -d postgres smtp4dev                              # database and test mail
cd backend/src/HelpDesk.Api && dotnet run                           # http://localhost:5163 (Development settings included)
cd frontend && npm install && npm start                             # http://localhost:4200, proxies /api to the API
```

`appsettings.Development.json` carries development-only values (DB, JWT key) so `dotnet run` works immediately.
Production must supply them as environment variables; the API refuses to start without `Jwt__SecretKey`.

## Database and migrations

On startup the API applies migrations if any exist, otherwise it creates the schema from the model.
The model changed substantially (new tables and columns), so the earlier two migrations were removed.
Generate a fresh baseline once, then commit it:

```bash
dotnet tool install --global dotnet-ef        # once
dotnet ef migrations add InitialCreate \
  --project backend/src/HelpDesk.Infrastructure --startup-project backend/src/HelpDesk.Api \
  --output-dir Persistence/Migrations
```

Drop the dev database first if it was created without migrations (`docker compose down -v`).

## Tests

```bash
dotnet test backend/tests/HelpDesk.Tests --collect:"XPlat Code Coverage"
cd frontend && npm run build
```

xUnit + Moq cover: status transition table, working-day calculator, priority rules, assignment selection,
approval and self-approval block, access rules (404 for others), details/attachment validation,
AI confidentiality guard and template fallback, message-enhancement mock/cache behavior, and login lockout behaviour.

## Architecture

```
backend/src
  HelpDesk.Domain          entities, enums (no dependencies)
  HelpDesk.Application     DTOs, validators (FluentValidation), service interfaces, pure business rules:
                           StatusTransitionPolicy, WorkingDayCalculator, PriorityRules, AssigneeSelector,
                           RequestAccessPolicy, ApprovalPolicy, ConfidentialityGuard, AttachmentRules, RequestDetailsRules
  HelpDesk.Infrastructure  EF Core + Identity, service implementations (requests, users, auth, dashboard,
                           assignment, e-mail, AI, file storage), seeding
  HelpDesk.Api             thin controllers, JWT, global exception handler, validation filter, rate limiting, headers
frontend/src/app           core (auth, API services, guards, interceptor), shared UI, layout, features
```

Rules that are easy to unit test live as pure classes in Application. Orchestration that needs the database sits in
Infrastructure services; controllers only call services and return DTOs.

### Workflow

`New → In progress → Blocked / Waiting for approval → Resolved → Reopened → In progress`. Invalid moves return **409**, permission problems **403**.

- Employment Letters start in *Waiting for approval* and e-mail the Manager. Approval auto-assigns an assignee and moves to *In progress*;
  if nobody is available it returns to *New* and Admin is e-mailed. **Rejection closes the request** (the brief has no "Rejected" status),
  records the reason, and a rejected request cannot be reopened.
- Other requests are auto-assigned (fewest open requests, ties to the longest-idle assignee) and stay *New* until the assignee starts work.
- A letter cannot be resolved until the finished PDF is uploaded.
- When a requester answers a *Blocked* request, it moves back to *In progress*.
- Deadlines use working days (weekends skipped; optional holidays via `Sla__Holidays=2026-12-25,2027-01-26`).

### Security decisions

- **Other people's requests return 404, not 403**, so a request's existence is never revealed. This also applies to confidential grievances for non-assignees.
- Confidential grievances: visible only to the requester, its assignee and Admin; e-mails contain no title or description; blocked from the AI service by a hard guard (unit tested); counts only in reports.
- Every endpoint is checked on the server (401/403). Angular guards only improve the experience.
- Login: generic error, lockout after 5 failures (15 min), Admin unlock, rate limit 10/min per IP, JWT with expiry, 401 triggers automatic logout.
- Password reset: generic request response, single-use Identity reset token, and rate limit 5 requests per 5 min per IP. Reset links are sent through the configured SMTP server.
- Uploads: type, size and file-signature checks; random names; stored outside any web root; downloads only through an authorised endpoint.
- Secrets only from environment variables; `.env` is git-ignored, `.env.example` is committed.

## Environment variables

| Variable | Purpose |
|---|---|
| `ConnectionStrings__DefaultConnection` | PostgreSQL connection |
| `Jwt__SecretKey` (base64, 32+ bytes), `Jwt__Issuer`, `Jwt__Audience`, `Jwt__ExpiryMinutes` | Token signing |
| `App__BaseUrl` | Link base used in e-mails |
| `Cors__Origins` | Allowed browser origins (not needed behind the proxy) |
| `Smtp__Host`, `Smtp__Port`, `Smtp__From`, `Smtp__User`, `Smtp__Password`, `Smtp__UseSsl` | Outgoing mail |
| `Storage__Root`, `Storage__MaxUploadMb` | Upload folder and size limit |
| `Seed__Password`, `Seed__DemoData` | Seed account password, sample requests |
| `Testing__EnableTestEndpoints` | `POST /api/test/reset` for QA. Keep `false` in production |
| `Ai__ApiKey`, `Ai__Model`, `Ai__Endpoint`, `Ai__TimeoutSeconds` | Optional AI letter drafts. Without a key the template is used |
| `Ai__EnhanceApiKey`, `Ai__EnhanceModel`, `Ai__EnhanceEndpoint` | Optional message enhancement settings. Docker maps `AI_API_KEY`, `AI_ENDPOINT`, and `AI_MODEL` to the Groq OpenAI-compatible API (defaults to `openai/gpt-oss-20b`); without a key the composer uses its local mock rewrite. Configured requests are cached briefly and limited to 15 per user per minute |
| `Swagger__Enabled` | Swagger UI outside Development |

## QA support

Swagger at `/swagger` (paste a JWT from `POST /api/auth/login`). Every interactive element has a `data-testid`.
`POST /api/test/reset` clears requests and restores seed data when `Testing__EnableTestEndpoints=true`.
Outgoing notification and password-reset mail use the configured SMTP server (smtp4dev in the local Docker setup).

## Known issues and limits

- Not covered: approval reminder e-mails (US-905) and AI priority suggestions (US-1404), both "Could have".
- One API instance is assumed (reference numbers use an in-process lock; the unique index is the safety net).
- E-mail is sent inline with a 5 second timeout; a queue would be better at scale.
- The AI draft calls the Anthropic Messages API directly behind `IAiAssistantService`; swap the implementation to change provider.
