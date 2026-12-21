# HR HelpDesk – Role-Permission Matrix

## 1. Overview

The HR HelpDesk uses role-based access control (RBAC) to ensure that users can access only the features and information permitted by their roles.

The application has four primary roles:

1. Requester
2. Assignee
3. Admin
4. HR Manager

Each user has one primary application role. All permissions must be enforced on the backend, not only through the Angular frontend.

## 2. General Permission Matrix

| Feature / Action | Requester | Assignee | Admin | HR Manager |
|---|---|---|---|---|
| Login / Logout | Yes | Yes | Yes | Yes |
| View own profile | Yes | Yes | Yes | Yes |
| Create HR request | Yes | No | Yes | Yes |
| View own requests | Yes | Yes | Yes | Yes |
| View all requests | No | No | Yes | No |
| View assigned requests | No | Yes | Yes | No |
| Update request status | No | Yes | Yes | No |
| Reopen own resolved request | Yes | No | Yes | No |
| Change request priority | No | Yes | Yes | No |
| Add public comments | Yes | Yes | Yes | No |
| Add internal notes | No | Yes | Yes | No |
| Upload attachments | Yes | Yes | Yes | No |
| Download permitted attachments | Yes | Yes | Yes | Yes |
| Manage users | No | No | Yes | No |
| Manage sub-categories | No | No | Yes | No |
| Manage assignee availability | No | No | Yes | No |
| Assign / Reassign requests | No | No | Yes | No |
| View pending approvals | No | No | Yes | Yes |
| Approve / Reject requests | No | No | Yes | Yes |
| View Admin dashboard | No | No | Yes | No |
| View Admin reports | No | No | Yes | No |

## 3. Requester Permissions

A Requester is an employee who raises HR requests.

### Allowed Actions
- Create a new HR request.
- View only their own requests.
- Track request status and priority.
- Add comments to their requests.
- Upload supporting documents.
- View permitted attachments.
- Reopen their own resolved requests with a reason.

### Restrictions
- Cannot view another employee's requests.
- Cannot change request priority.
- Cannot assign or reassign requests.
- Cannot change request status to In Progress, Blocked or Resolved.
- Cannot add internal notes.
- Cannot approve their own request.

## 4. Assignee Permissions

An Assignee is an HR team member responsible for handling assigned requests.

### Allowed Actions
- View requests assigned to them.
- View request details and permitted history.
- Update request status according to workflow rules.
- Change request priority with a mandatory reason.
- Add public comments.
- Add internal notes.
- Upload completed documents.
- Download permitted attachments.

### Restrictions
- Cannot manage users or sub-categories.
- Cannot manually assign or reassign requests.
- Cannot access confidential grievances unless assigned to them.
- Cannot approve employment letter requests unless they also have the HR Manager or Admin role, which is not permitted under the single-primary-role model.

## 5. Admin Permissions

An Admin manages the application and monitors HR requests.

### Allowed Actions
- View and monitor all requests.
- Manage users and their primary roles.
- Activate and deactivate users.
- Manage HR sub-categories and their configuration.
- Manage assignee availability.
- Assign and reassign requests.
- Update request status.
- Change request priority with a reason.
- Add comments and internal notes.
- View assignment and request history.
- Approve or reject requests.
- View dashboard and reports.

### Responsibilities
- Ensure requests are assigned appropriately.
- Monitor unassigned and overdue requests.
- Maintain user and sub-category information.
- Ensure application access rules are followed.

## 6. HR Manager Permissions

The HR Manager is responsible for approval-related operations.

### Allowed Actions
- View the pending approvals list.
- View the details of requests requiring approval.
- Approve employment letter requests.
- Reject requests with a mandatory reason.
- View approval history.
- Download attachments when authorized.

### Restrictions
- Cannot approve their own request.
- Cannot manage application users or sub-categories.
- Cannot access the Admin dashboard.
- Cannot view confidential grievances unless separately authorized by the applicable access rules.

## 7. Confidential Grievance Access Rules

Confidential grievances require stricter access control.

| User | Access |
|---|---|
| Requester who created the grievance | Allowed |
| HR Assignee assigned to the grievance | Allowed |
| Admin | Allowed |
| Other Assignees | Denied |
| HR Manager | Denied unless separately authorized as the request's Assignee, which is not part of the single-primary-role model |

Additional rules:

- Confidentiality restrictions apply from the moment of request creation.
- Unauthorized users receive HTTP 404.
- Confidential comments and attachments follow the same visibility restrictions.
- Confidential grievance data must never be sent to the AI service.
- Emails must not contain the grievance title or description.
- Reports may include grievance counts but not grievance content.

## 8. Backend Authorization Rules

The backend must enforce authorization for every protected endpoint.

- Use ASP.NET Core authorization policies.
- Validate the authenticated user's identity and role.
- Check request ownership and assignment before returning request data.
- Apply confidential-request checks before retrieving details, comments or attachments.
- Return HTTP 401 for unauthenticated requests.
- Return HTTP 403 for authenticated users who lack permission to perform an action.
- Return HTTP 404 when a user attempts to access a request they are not permitted to see, as required by the project stories.

## 9. Conclusion

This permission matrix defines the access boundaries for Requester, Assignee, Admin and HR Manager roles.

All permissions must be enforced through backend authorization and business rules to protect employee information and maintain the confidentiality of HR requests.