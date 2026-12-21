/** Shows one-click sign-in for the seeded demo accounts on the login page. Set to false for a real deployment. */
export const SHOW_DEMO_ACCOUNTS = true;

// Roles allowed to view requests during the panel demo.
export const DEMO_REQUESTS_VISIBLE_ROLES = ['Requester', 'Assignee', 'HR Manager', 'Admin'];
export const DEMO_REQUEST_ERROR = 'Requests are temporarily unavailable. Please try again later.';

export function canShowDemoRequests(role: string | null): boolean {
  return role !== null && DEMO_REQUESTS_VISIBLE_ROLES.includes(role);
}

export const DEMO_ACCOUNTS = [
  { label: 'Employee', name: 'Ayushman Singh', email: 'ayushman@helpdesk.local' },
  { label: 'Assignee', name: 'Priya Sharma', email: 'priya@helpdesk.local' },
  { label: 'HR manager', name: 'Vikram Sethi', email: 'hrmanager@helpdesk.local' },
  { label: 'Admin', name: 'Neha Kapoor', email: 'admin@helpdesk.local' }
];
export const DEMO_PASSWORD = 'Welcome@123';

export const ALLOWED_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.docx'];
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
