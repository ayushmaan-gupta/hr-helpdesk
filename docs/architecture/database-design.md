# HR HelpDesk System – Database Design

## 1. Overview

The HR HelpDesk System uses PostgreSQL as its relational database. Entity Framework Core will manage database operations and migrations.

The database is designed to support user authentication, HR requests, priorities, assignments, approvals, comments, attachments, request history and administrative monitoring.

## 2. Database Tables

### 2.1 Users and Roles

**Users**

Stores employee and application-user information.

| Column | Type | Description |
|---|---|---|
| Id | UUID | Primary key |
| FullName | VARCHAR | User's full name |
| Email | VARCHAR | Unique email address |
| IsActive | BOOLEAN | Account active status |
| IsLocked | BOOLEAN | Account lock status |
| CreatedAt | TIMESTAMPTZ | Account creation time |

Authentication credentials and role assignments will be managed through ASP.NET Core Identity.

**Roles**

Stores application roles through ASP.NET Core Identity.

Required roles:
- Requester
- Assignee
- Admin
- HR Manager

A user may have an authorized role or combination of roles according to the application's access rules.

### 2.2 Categories and Sub-categories

**Categories**

| Column | Type | Description |
|---|---|---|
| Id | UUID | Primary key |
| Name | VARCHAR | Category name |
| Description | TEXT | Category description |
| IsActive | BOOLEAN | Active status |

**SubCategories**

| Column | Type | Description |
|---|---|---|
| Id | UUID | Primary key |
| CategoryId | UUID | Foreign key to Categories |
| Name | VARCHAR | Sub-category name |
| Description | TEXT | Description |
| DefaultPriority | VARCHAR | Default priority |
| RequiresApproval | BOOLEAN | Approval requirement |
| IsConfidential | BOOLEAN | Confidentiality flag |
| RequiresAttachment | BOOLEAN | Attachment requirement |
| SlaWorkingDays | INTEGER | SLA duration in working days |
| IsActive | BOOLEAN | Active status |

Initial HR sub-categories:

1. Employment Letters
2. Onboarding & Offboarding
3. Benefits & Insurance
4. Grievance
5. Employee Records Update
6. Leave & Attendance Corrections
7. Policy Guidance

### 2.3 HR Requests

**Requests**

Stores the main HR request information.

| Column | Type | Description |
|---|---|---|
| Id | UUID | Primary key |
| ReferenceNumber | VARCHAR | Unique request reference |
| RequesterId | UUID | Foreign key to Users |
| SubCategoryId | UUID | Foreign key to SubCategories |
| Title | VARCHAR | Request title |
| Description | TEXT | Request description |
| Priority | VARCHAR | Critical, High, Medium or Low |
| Status | VARCHAR | Current request status |
| AssignedToId | UUID | Assigned HR Assignee; nullable |
| CreatedAt | TIMESTAMPTZ | Creation time in UTC |
| UpdatedAt | TIMESTAMPTZ | Last update time |
| ResolvedAt | TIMESTAMPTZ | Resolution time; nullable |

Every request must have a valid priority.

The default priority comes from the selected sub-category. Authorized changes must include a reason and be recorded in request history.

### 2.4 HR-Specific Request Details

Different HR sub-categories require different information. These details should be stored separately rather than adding many unrelated nullable columns to the main Requests table.

**EmploymentLetterDetails**

| Column | Type | Description |
|---|---|---|
| Id | UUID | Primary key |
| RequestId | UUID | Foreign key to Requests |
| LetterType | VARCHAR | Verification, salary, experience, etc. |
| Purpose | TEXT | Purpose of the letter |
| AddressedTo | VARCHAR | Recipient of the letter |

**EmployeeRecordUpdateDetails**

| Column | Type | Description |
|---|---|---|
| Id | UUID | Primary key |
| RequestId | UUID | Foreign key to Requests |
| FieldToChange | VARCHAR | Name, address or emergency contact |
| OldValue | TEXT | Existing value |
| NewValue | TEXT | Requested value |

A supporting document is mandatory.

**LeaveAttendanceCorrectionDetails**

| Column | Type | Description |
|---|---|---|
| Id | UUID | Primary key |
| RequestId | UUID | Foreign key to Requests |
| CorrectionDate | DATE | Date requiring correction |
| ReferenceId | VARCHAR | Internal system reference |

The date and reference are mandatory. Future dates and malformed references must be rejected.

### 2.5 Request Assignments

**AssignmentHistory**

Records assignment and reassignment activity.

| Column | Type | Description |
|---|---|---|
| Id | UUID | Primary key |
| RequestId | UUID | Foreign key to Requests |
| AssignedToId | UUID | Assignee user ID |
| AssignedById | UUID | User or system responsible |
| AssignedAt | TIMESTAMPTZ | Assignment time |
| Reason | TEXT | Optional assignment reason |

The current assignee is also maintained on the Requests table.

### 2.6 Approval Management

**Approvals**

Stores approval decisions for requests requiring authorization.

| Column | Type | Description |
|---|---|---|
| Id | UUID | Primary key |
| RequestId | UUID | Foreign key to Requests |
| ApproverId | UUID | HR Manager or Admin |
| Status | VARCHAR | Pending, Approved or Rejected |
| Reason | TEXT | Approval or rejection reason |
| CreatedAt | TIMESTAMPTZ | Approval creation time |
| DecidedAt | TIMESTAMPTZ | Decision time; nullable |

Employment Letter requests must enter Waiting for Approval automatically.

No assignee should work on these requests until approval is granted.

A requester cannot approve their own request.

### 2.7 Comments and Internal Notes

**Comments**

| Column | Type | Description |
|---|---|---|
| Id | UUID | Primary key |
| RequestId | UUID | Foreign key to Requests |
| AuthorId | UUID | Foreign key to Users |
| Content | TEXT | Comment content |
| IsInternal | BOOLEAN | Identifies internal notes |
| CreatedAt | TIMESTAMPTZ | Creation time in UTC |

Internal notes are visible only to authorized Assignees and Admins. They must never be included in requester-facing API responses.

### 2.8 Attachments

**Attachments**

| Column | Type | Description |
|---|---|---|
| Id | UUID | Primary key |
| RequestId | UUID | Foreign key to Requests |
| UploadedById | UUID | Foreign key to Users |
| FileName | VARCHAR | Original file name |
| StoragePath | VARCHAR | Secure storage reference |
| ContentType | VARCHAR | File content type |
| FileSize | BIGINT | File size |
| UploadedAt | TIMESTAMPTZ | Upload time |

Files will be stored using secure file storage. PostgreSQL will store their metadata and storage references.

File type, size and access permissions must be validated.

### 2.9 Request History

**RequestHistory**

Maintains an audit trail of important request changes.

| Column | Type | Description |
|---|---|---|
| Id | UUID | Primary key |
| RequestId | UUID | Foreign key to Requests |
| ChangedById | UUID | User responsible for change |
| FieldName | VARCHAR | Changed field |
| OldValue | TEXT | Previous value |
| NewValue | TEXT | Updated value |
| Reason | TEXT | Reason for change |
| ChangedAt | TIMESTAMPTZ | Change time in UTC |

This table records status and priority changes, including the previous value, new value, user, timestamp and reason where required.

### 2.10 Notifications

**Notifications**

Stores notification records for relevant request events.

| Column | Type | Description |
|---|---|---|
| Id | UUID | Primary key |
| UserId | UUID | Recipient |
| RequestId | UUID | Related request |
| EventType | VARCHAR | Notification event |
| DeliveryStatus | VARCHAR | Pending, Sent or Failed |
| CreatedAt | TIMESTAMPTZ | Creation time |
| SentAt | TIMESTAMPTZ | Delivery time; nullable |

Email delivery failures must not interrupt the main request workflow.

## 3. Main Relationships

| Relationship | Cardinality |
|---|---|
| Category → SubCategories | One-to-Many |
| SubCategory → Requests | One-to-Many |
| User → Requests (Requester) | One-to-Many |
| User → Requests (Assignee) | One-to-Many |
| Request → AssignmentHistory | One-to-Many |
| Request → Approvals | One-to-Many |
| Request → Comments | One-to-Many |
| Request → Attachments | One-to-Many |
| Request → RequestHistory | One-to-Many |
| Request → Notifications | One-to-Many |
| Request → EmploymentLetterDetails | One-to-One, where applicable |
| Request → EmployeeRecordUpdateDetails | One-to-One, where applicable |
| Request → LeaveAttendanceCorrectionDetails | One-to-One, where applicable |

## 4. Important Database Rules

1. Every request must have a valid priority.
2. Request reference numbers must be unique.
3. Request creation timestamps must be stored in UTC.
4. Sub-category default priorities must be applied automatically.
5. Confidential grievance records must have restricted access.
6. Internal notes must not be exposed to requesters.
7. Employment letter requests require HR Manager approval.
8. Employee record updates require supporting documents.
9. Leave and attendance corrections require a valid date and internal reference.
10. Deactivated sub-categories must remain linked to historical requests.
11. Assignment, approval, priority and status changes must be auditable.
12. All access restrictions must be enforced by the backend.

## 5. Database Technology

- Database: PostgreSQL
- ORM: Entity Framework Core
- Migrations: EF Core Migrations
- Primary keys: UUID
- Timestamps: TIMESTAMPTZ
- Backend database access: Infrastructure Layer

## 6. Conclusion

This database design provides a structured foundation for the HR HelpDesk System. It separates general request information from HR-specific details and maintains dedicated records for assignments, approvals, comments, attachments and request history.

The design will be reviewed and refined before implementing the corresponding Domain entities and EF Core configurations.