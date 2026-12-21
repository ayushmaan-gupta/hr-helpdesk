import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { Role } from './models';

export type NotificationTone = 'info' | 'action' | 'success' | 'warning' | 'urgent';

export interface AppNotification {
  id: string;
  title: string;
  description: string;
  time: string;
  status: string;
  tone: NotificationTone;
  icon: string;
  urgent: boolean;
  route: string;
  unread: boolean;
}

interface NotificationSeed extends Omit<AppNotification, 'unread'> {
  initiallyUnread: boolean;
}

const NOTIFICATIONS: Record<Role, NotificationSeed[]> = {
  Requester: [
    {
      id: 'employee-leave-approved',
      title: 'Leave request approved',
      description: 'Your leave request for Jan 12-16 was approved by HR.',
      time: '12m ago',
      status: 'Approved',
      tone: 'success',
      icon: 'check',
      urgent: false,
      route: '/my-requests',
      initiallyUnread: true
    },
    {
      id: 'employee-request-progress',
      title: 'Your request is in progress',
      description: 'An Assignee has started working on your HR request.',
      time: '1h ago',
      status: 'In progress',
      tone: 'info',
      icon: 'clock',
      urgent: false,
      route: '/my-requests',
      initiallyUnread: true
    },
    {
      id: 'employee-document-ready',
      title: 'Employment letter ready',
      description: 'Your completed document is available to download.',
      time: 'Yesterday',
      status: 'Ready to download',
      tone: 'success',
      icon: 'file',
      urgent: false,
      route: '/my-requests',
      initiallyUnread: true
    },
    {
      id: 'employee-policy-reminder',
      title: 'Policy acknowledgement reminder',
      description: 'Please review the updated workplace policy by Friday.',
      time: '2 days ago',
      status: 'Reminder',
      tone: 'warning',
      icon: 'calendar',
      urgent: false,
      route: '/my-requests',
      initiallyUnread: false
    }
  ],
  Assignee: [
    {
      id: 'assignee-new-ticket',
      title: 'New request assigned to you',
      description: 'HR-2026-0015 · High priority · Due tomorrow.',
      time: '3m ago',
      status: 'New ticket',
      tone: 'action',
      icon: 'inbox',
      urgent: true,
      route: '/assigned',
      initiallyUnread: true
    },
    {
      id: 'assignee-employee-reply',
      title: 'Employee replied',
      description: 'Ananya Rao added a message to HR-2026-0005.',
      time: '18m ago',
      status: 'New reply',
      tone: 'info',
      icon: 'mail',
      urgent: false,
      route: '/assigned',
      initiallyUnread: true
    },
    {
      id: 'assignee-sla-warning',
      title: 'Request approaching its deadline',
      description: 'HR-2026-0007 is due in 2 hours. Review it soon.',
      time: '32m ago',
      status: 'SLA warning',
      tone: 'urgent',
      icon: 'alert',
      urgent: true,
      route: '/assigned',
      initiallyUnread: true
    },
    {
      id: 'assignee-request-reopened',
      title: 'Request reopened',
      description: 'HR-2026-0009 was reopened and returned to your queue.',
      time: '2h ago',
      status: 'Reopened',
      tone: 'warning',
      icon: 'refresh',
      urgent: false,
      route: '/assigned',
      initiallyUnread: false
    }
  ],
  'HR Manager': [
    {
      id: 'hr-approval-pending',
      title: 'Approval request waiting',
      description: 'An employment letter request is waiting for your decision.',
      time: '5m ago',
      status: 'Action required',
      tone: 'action',
      icon: 'shield',
      urgent: true,
      route: '/approvals',
      initiallyUnread: true
    },
    {
      id: 'hr-escalated-query',
      title: 'Escalated HR query',
      description: 'A request needs urgent review before its service deadline.',
      time: '26m ago',
      status: 'Escalated',
      tone: 'urgent',
      icon: 'alert',
      urgent: true,
      route: '/approvals',
      initiallyUnread: true
    },
    {
      id: 'hr-onboarding-review',
      title: 'Onboarding checklist pending review',
      description: 'A new employee checklist is ready for your review.',
      time: '1h ago',
      status: 'Pending review',
      tone: 'warning',
      icon: 'users',
      urgent: false,
      route: '/approvals',
      initiallyUnread: true
    },
    {
      id: 'hr-policy-signoff',
      title: 'Policy document submitted',
      description: 'A revised policy document is ready for sign-off.',
      time: 'Yesterday',
      status: 'Sign-off',
      tone: 'info',
      icon: 'file',
      urgent: false,
      route: '/approvals',
      initiallyUnread: false
    }
  ],
  Admin: [
    {
      id: 'admin-access-request',
      title: 'Role access request',
      description: 'A request to grant elevated access is awaiting review.',
      time: '8m ago',
      status: 'Action required',
      tone: 'action',
      icon: 'userplus',
      urgent: true,
      route: '/admin/users',
      initiallyUnread: true
    },
    {
      id: 'admin-integration-alert',
      title: 'Mail integration needs attention',
      description: 'A notification delivery attempt failed. Check system activity.',
      time: '21m ago',
      status: 'System alert',
      tone: 'urgent',
      icon: 'pulse',
      urgent: true,
      route: '/admin/activity',
      initiallyUnread: true
    },
    {
      id: 'admin-audit-report',
      title: 'Monthly audit report is ready',
      description: 'The latest request and SLA summary is available on the dashboard.',
      time: '3h ago',
      status: 'Report ready',
      tone: 'success',
      icon: 'chart',
      urgent: false,
      route: '/admin/dashboard',
      initiallyUnread: true
    },
    {
      id: 'admin-security-alert',
      title: 'Security policy alert',
      description: 'A sign-in attempt was flagged for administrator review.',
      time: 'Yesterday',
      status: 'Security',
      tone: 'warning',
      icon: 'lock',
      urgent: true,
      route: '/admin/users',
      initiallyUnread: false
    }
  ]
};

const ROLE_LABEL: Record<Role, string> = {
  Requester: 'Employee',
  Assignee: 'Assignee',
  'HR Manager': 'HR Agent',
  Admin: 'Admin'
};

@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private auth = inject(AuthService);
  private readIdsByRole = signal<Partial<Record<Role, string[]>>>({});

  readonly roleLabel = computed(() => {
    const role = this.auth.role();
    return role ? ROLE_LABEL[role] : '';
  });

  readonly items = computed<AppNotification[]>(() => {
    const role = this.auth.role();
    if (!role) return [];
    const readIds = this.readIdsByRole()[role] ?? [];
    return NOTIFICATIONS[role].map(item => ({
      ...item,
      unread: item.initiallyUnread && !readIds.includes(item.id)
    }));
  });

  readonly unreadCount = computed(() => this.items().filter(item => item.unread).length);

  markRead(id: string) {
    const role = this.auth.role();
    if (!role || !NOTIFICATIONS[role].some(item => item.id === id && item.initiallyUnread)) return;

    this.readIdsByRole.update(state => ({
      ...state,
      [role]: [...new Set([...(state[role] ?? []), id])]
    }));
  }

  markAllRead() {
    const role = this.auth.role();
    if (!role) return;

    this.readIdsByRole.update(state => ({
      ...state,
      [role]: [...new Set([
        ...(state[role] ?? []),
        ...NOTIFICATIONS[role].filter(item => item.initiallyUnread).map(item => item.id)
      ])]
    }));
  }

}
