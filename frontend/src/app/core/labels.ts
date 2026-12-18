import { FormType, Priority, RequestStatus, RequestListItem } from './models';

export const STATUS_LABEL: Record<RequestStatus, string> = {
  New: 'New', InProgress: 'In progress', Blocked: 'Blocked',
  WaitingForApproval: 'Waiting for approval', Resolved: 'Resolved', Reopened: 'Reopened'
};

export const STATUS_ACTION: Partial<Record<RequestStatus, string>> = {
  InProgress: 'Start work', Blocked: 'Mark as blocked', Resolved: 'Resolve request', WaitingForApproval: 'Ask for manager approval'
};

export const STATUSES: RequestStatus[] = ['New', 'InProgress', 'Blocked', 'WaitingForApproval', 'Resolved', 'Reopened'];
export const PRIORITIES: Priority[] = ['Critical', 'High', 'Medium', 'Low'];
export const PRIORITY_RANK: Record<Priority, number> = { Critical: 1, High: 2, Medium: 3, Low: 4 };

export const FORM_ICON: Record<FormType, string> = {
  EmploymentLetter: 'file', RecordUpdate: 'edit', AttendanceCorrection: 'calendar', Grievance: 'lock', Generic: 'info'
};

export const LETTER_TYPES = ['Employment verification', 'Salary certificate', 'Experience letter', 'Relieving letter', 'Other'];
export const RECORD_FIELDS = ['Legal name', 'Address', 'Emergency contact', 'Bank account', 'Marital status'];

export function slaText(r: Pick<RequestListItem, 'status' | 'workingDaysLeft' | 'isOverdue' | 'dueAtUtc'>): string {
  if (r.status === 'Resolved') return 'Done';
  if (r.workingDaysLeft == null) return 'No due date';
  const d = r.workingDaysLeft;
  if (r.isOverdue) return d === 0 ? 'Overdue today' : `Overdue by ${Math.abs(d)} working day${Math.abs(d) === 1 ? '' : 's'}`;
  if (d === 0) return 'Due today';
  return `${d} working day${d === 1 ? '' : 's'} left`;
}

export function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} day${d === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function initials(name: string): string {
  return name.split(' ').filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join('');
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export const DETAIL_LABEL: Record<string, string> = {
  letterType: 'Letter type', purpose: 'Purpose', addressedTo: 'Addressed to', field: 'Field to change',
  oldValue: 'Current value', newValue: 'New value', date: 'Date affected', reference: 'Attendance reference', acknowledged: 'Confidentiality noted'
};
