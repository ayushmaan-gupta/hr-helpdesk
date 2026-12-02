# HR HelpDesk – Status Transition Matrix

## 1. Overview

The HR HelpDesk uses a controlled status workflow to track requests from creation to resolution.

Every status change must be validated by the backend. Invalid transitions must be rejected with HTTP 409 Conflict.

## 2. Request Status Definitions

| Status | Description |
|---|---|
| New | Request has been created but work has not started. |
| In Progress | An Assignee is actively working on the request. |
| Blocked | Work cannot continue because information or an external action is pending. |
| Waiting for Approval | Request is awaiting an approval decision from an authorized approver. |
| Resolved | The requested service or action has been completed. |
| Reopen | Requester is not satisfied with the resolution and requests further work. |

## 3. Allowed Status Transitions

| Current Status | Next Status | Who Can Perform It | Conditions |
|---|---|---|---|
| New | In Progress | Assignee / Admin / System | Request is eligible for processing. |
| In Progress | Blocked | Assignee / Admin | A reason is mandatory. |
| Blocked | In Progress | Assignee / Admin | Pending information or action is available. |
| In Progress | Waiting for Approval | Assignee / Admin / System | Approval is required. |
| Waiting for Approval | In Progress | System | HR Manager or Admin approves the request; assignment follows. |
| In Progress | Resolved | Assignee / Admin | Work is completed. |
| Resolved | Reopen | Requester / Admin | Requester must provide a reason. |
| Reopen | In Progress | System / Assignee / Admin | Request returns for further work, retaining its assignee when available. |

**Important:** Employment Letter requests enter Waiting for Approval automatically when created. They must not be assigned for processing until approval is granted.

## 4. Invalid Transitions

The following examples must be rejected:

| Current Status | Requested Status | Reason |
|---|---|---|
| New | Resolved | Work cannot be resolved before processing. |
| New | Blocked | Processing has not started. |
| Resolved | In Progress | Reopening is required first. |
| Waiting for Approval | Resolved | Approval and processing have not been completed. |
| Blocked | Resolved | Request must return to In Progress before resolution. |
| In Progress | Reopen | Reopening is permitted only from Resolved. |

Invalid transitions return:

**HTTP 409 – Conflict**

The response must contain a clear error message.

## 5. Role-Based Transition Permissions

| Action | Requester | Assignee | Admin | HR Manager |
|---|---|---|---|---|
| Create request with New status | Yes | No | Yes | Yes |
| Set In Progress | No | Yes | Yes | No |
| Set Blocked | No | Yes | Yes | No |
| Set Waiting for Approval | No | Yes | Yes | No |
| Set Resolved | No | Yes | Yes | No |
| Reopen own resolved request | Yes | No | Yes | No |
| Approve pending request | No | No | Yes | Yes |
| Reject pending request | No | No | Yes | Yes |

System-generated transitions are performed by backend workflow services and are not direct user actions.

## 6. Special Workflow: Employment Letter Approval

Employment Letter requests require HR Manager approval before processing.

### Approval Flow

1. Requester creates an Employment Letter request.
2. System automatically sets the status to Waiting for Approval.
3. HR Manager receives an approval notification.
4. HR Manager reviews the request.
5. HR Manager approves or rejects the request.

### If Approved

- Approval decision is recorded.
- Request is automatically assigned to an available HR Assignee.
- Status changes to In Progress.
- Assignee can begin processing.

### If Rejected

- Rejection reason is recorded.
- Requester is notified.
- Request does not proceed to processing.

The rejection outcome is recorded as an approval decision. A separate rejected request status is not defined in the current project requirements.

## 7. Reopening Workflow

A requester can reopen their own resolved request if the result is unsatisfactory.

Rules:

- Only Resolved requests can be reopened.
- A reopening reason is mandatory.
- The request returns to In Progress.
- The same assignee is retained when available.
- A reopened event notification is sent.
- The reopening action is recorded in request history.

## 8. Status History and Audit

Every status transition must be recorded.

The history should contain:

| Field | Description |
|---|---|
| RequestId | Related request |
| PreviousStatus | Status before the change |
| NewStatus | Status after the change |
| ChangedBy | User or system responsible |
| ChangedAt | UTC timestamp |
| Note | Optional explanation or reason |

This history provides an audit trail of request activity.

## 9. Backend Implementation Rules

- Implement transition validation in a dedicated service or pure transition-rule class.
- Controllers must not contain workflow business logic.
- Validate the current status before applying a transition.
- Enforce role permissions on the backend.
- Require reasons for Blocked and Reopen actions.
- Record every successful transition.
- Use HTTP 409 for invalid transitions.
- Write unit tests for permitted and rejected transitions.

## 10. Conclusion

The status-transition matrix ensures that every HR HelpDesk request follows a controlled and auditable workflow.

It prevents unauthorized or invalid status changes while supporting approval, blocking, resolution and reopening operations.