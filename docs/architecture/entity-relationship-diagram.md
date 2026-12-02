# HR HelpDesk System – Entity Relationship Diagram

## 1. ER Diagram

```mermaid
erDiagram
    USERS ||--o{ REQUESTS : submits
    USERS ||--o{ REQUESTS : assigned_to
    USERS ||--o{ ASSIGNMENT_HISTORY : receives
    USERS ||--o{ APPROVALS : approves
    USERS ||--o{ COMMENTS : writes
    USERS ||--o{ ATTACHMENTS : uploads
    USERS ||--o{ REQUEST_HISTORY : changes
    USERS ||--o{ NOTIFICATIONS : receives

    CATEGORIES ||--o{ SUBCATEGORIES : contains
    SUBCATEGORIES ||--o{ REQUESTS : classifies

    REQUESTS ||--o{ ASSIGNMENT_HISTORY : has
    REQUESTS ||--o{ APPROVALS : requires
    REQUESTS ||--o{ COMMENTS : contains
    REQUESTS ||--o{ ATTACHMENTS : contains
    REQUESTS ||--o{ REQUEST_HISTORY : tracks
    REQUESTS ||--o{ NOTIFICATIONS : generates

    REQUESTS ||--o| EMPLOYMENT_LETTER_DETAILS : has
    REQUESTS ||--o| EMPLOYEE_RECORD_UPDATE_DETAILS : has
    REQUESTS ||--o| LEAVE_ATTENDANCE_DETAILS : has

    USERS {
        uuid Id PK
        string FullName
        string Email
        boolean IsActive
    }

    CATEGORIES {
        uuid Id PK
        string Name
        string Description
        boolean IsActive
    }

    SUBCATEGORIES {
        uuid Id PK
        uuid CategoryId FK
        string Name
        string DefaultPriority
        boolean RequiresApproval
        boolean IsConfidential
        boolean RequiresAttachment
        int SlaWorkingDays
    }

    REQUESTS {
        uuid Id PK
        string ReferenceNumber
        uuid RequesterId FK
        uuid SubCategoryId FK
        uuid AssignedToId FK
        string Title
        string Description
        string Priority
        string Status
        datetime CreatedAt
        datetime UpdatedAt
    }

    ASSIGNMENT_HISTORY {
        uuid Id PK
        uuid RequestId FK
        uuid AssignedToId FK
        uuid AssignedById FK
        datetime AssignedAt
    }

    APPROVALS {
        uuid Id PK
        uuid RequestId FK
        uuid ApproverId FK
        string Status
        string Reason
        datetime DecidedAt
    }

    COMMENTS {
        uuid Id PK
        uuid RequestId FK
        uuid AuthorId FK
        string Content
        boolean IsInternal
        datetime CreatedAt
    }

    ATTACHMENTS {
        uuid Id PK
        uuid RequestId FK
        uuid UploadedById FK
        string FileName
        string StoragePath
        string ContentType
    }

    REQUEST_HISTORY {
        uuid Id PK
        uuid RequestId FK
        uuid ChangedById FK
        string FieldName
        string OldValue
        string NewValue
        string Reason
        datetime ChangedAt
    }

    NOTIFICATIONS {
        uuid Id PK
        uuid UserId FK
        uuid RequestId FK
        string EventType
        string DeliveryStatus
        datetime CreatedAt
    }

    EMPLOYMENT_LETTER_DETAILS {
        uuid Id PK
        uuid RequestId FK
        string LetterType
        string Purpose
        string AddressedTo
    }

    EMPLOYEE_RECORD_UPDATE_DETAILS {
        uuid Id PK
        uuid RequestId FK
        string FieldToChange
        string OldValue
        string NewValue
    }

    LEAVE_ATTENDANCE_DETAILS {
        uuid Id PK
        uuid RequestId FK
        date CorrectionDate
        string ReferenceId
    }
```

## 2. Relationship Explanation

| Relationship | Description |
|---|---|
| Users → Requests | A user can submit multiple requests. |
| Users → Requests | An assignee can handle multiple requests. |
| Categories → SubCategories | A category contains multiple sub-categories. |
| SubCategories → Requests | A sub-category can classify multiple requests. |
| Requests → Approvals | A request can have multiple approval records. |
| Requests → Comments | A request can contain multiple comments. |
| Requests → Attachments | A request can contain multiple attachments. |
| Requests → RequestHistory | A request can have multiple history records. |
| Requests → AssignmentHistory | A request can have multiple assignment records. |

## 3. Important Notes

- `PK` represents Primary Key.
- `FK` represents Foreign Key.
- `||` represents one.
- `o{` represents zero or many.
- HR-specific detail records are associated with their relevant requests.
- User roles and authentication credentials are managed through ASP.NET Core Identity.
- Confidentiality and authorization rules must be enforced by the backend.

## 4. Design Status

This ER diagram represents the proposed logical database design. Physical database constraints, indexes, Identity relationships and detailed approval-history requirements will be finalized before implementing EF Core migrations.