import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppNotification, NotificationsService } from '../../core/notifications.service';
import { IconComponent } from '../../shared/icon.component';

type NotificationFilter = 'all' | 'unread' | 'urgent';

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [RouterLink, IconComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1>Notifications</h1>
          <p>Updates and reminders for {{ feed.roleLabel() }}.</p>
        </div>
        <div class="page-actions">
          <button class="btn" type="button" (click)="feed.markAllRead()" [disabled]="feed.unreadCount() === 0">
            <app-icon name="check" [size]="16" />Mark all as read
          </button>
        </div>
      </div>

      <section class="card center-card" aria-label="Notification list">
        <div class="filters" role="tablist" aria-label="Filter notifications">
          @for (option of filters; track option.value) {
            <button type="button" role="tab"
              [attr.aria-selected]="filter() === option.value"
              [class.selected]="filter() === option.value"
              (click)="filter.set(option.value)">
              {{ option.label }}
              @if (option.value === 'unread' && feed.unreadCount() > 0) {
                <span class="filter-count">{{ feed.unreadCount() }}</span>
              }
            </button>
          }
        </div>

        @if (filtered().length) {
          <ul class="notification-list" data-testid="notifications-page-list">
            @for (item of filtered(); track item.id) {
              <li [class.unread]="item.unread" [class.urgent]="item.urgent">
                <span class="item-icon {{ item.tone }}"><app-icon [name]="item.icon" [size]="18" /></span>
                <div class="item-content">
                  <div class="item-heading">
                    <strong>{{ item.title }}</strong>
                    @if (item.unread) { <span class="unread-dot" aria-label="Unread"></span> }
                  </div>
                  <p>{{ item.description }}</p>
                  <div class="item-meta">
                    <span class="status {{ item.tone }}">{{ item.status }}</span>
                    <time>{{ item.time }}</time>
                  </div>
                  <div class="actions">
                    @if (item.unread) {
                      <button type="button" (click)="markRead(item)"><app-icon name="check" [size]="14" />Mark as read</button>
                    }
                    <a [routerLink]="item.route" (click)="feed.markRead(item.id)">View related requests <app-icon name="right" [size]="14" /></a>
                  </div>
                </div>
              </li>
            }
          </ul>
        } @else {
          <div class="empty">
            <span class="empty-icon"><app-icon [name]="filter() === 'urgent' ? 'check' : 'bell'" [size]="26" /></span>
            <h3>{{ filter() === 'urgent' ? 'No urgent notifications' : "You're all caught up!" }}</h3>
            <p>{{ filter() === 'urgent' ? 'There are no urgent updates for your role right now.' : 'New updates for your role will appear here.' }}</p>
          </div>
        }
      </section>
    </div>
  `,
  styles: [`
    .center-card { overflow: hidden; }
    .page-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .filters { display: flex; gap: 5px; padding: 12px 16px; border-bottom: 1px solid var(--line-2); }
    .filters button { display: inline-flex; align-items: center; gap: 6px; border: 0; border-radius: 8px; padding: 7px 11px; background: transparent; color: var(--muted); font-size: .84rem; font-weight: 600; }
    .filters button:hover { background: var(--bg); color: var(--ink); }
    .filters button.selected { background: var(--brand-soft); color: var(--brand-d); }
    .filter-count { min-width: 18px; padding: 0 5px; border-radius: 999px; background: var(--surface); font-size: .72rem; text-align: center; }
    .notification-list { list-style: none; margin: 0; padding: 0; }
    .notification-list li { display: flex; gap: 14px; padding: 17px 20px; border-bottom: 1px solid var(--line-2); transition: background .14s; }
    .notification-list li:last-child { border-bottom: 0; }
    .notification-list li.unread { background: color-mix(in srgb, var(--brand) 5%, var(--surface)); }
    .notification-list li.urgent.unread { background: color-mix(in srgb, var(--coral) 5%, var(--surface)); }
    .item-icon { width: 40px; height: 40px; display: grid; flex: none; place-items: center; border-radius: 50%; }
    .item-icon.info { background: var(--blue-soft); color: var(--blue-text); }
    .item-icon.action { background: var(--brand-soft); color: var(--brand-d); }
    .item-icon.success { background: var(--green-soft); color: var(--green-text); }
    .item-icon.warning { background: var(--amber-soft); color: var(--amber-text); }
    .item-icon.urgent { background: var(--coral-soft); color: var(--coral-text); }
    .item-content { min-width: 0; flex: 1; }
    .item-heading { display: flex; align-items: center; gap: 8px; color: var(--ink); }
    .item-heading strong { font-size: .94rem; }
    .unread-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--brand); }
    .item-content p { margin-top: 5px; color: var(--muted); font-size: .88rem; }
    .item-meta { display: flex; align-items: center; gap: 10px; margin-top: 10px; }
    .item-meta time { margin-left: auto; color: var(--faint); font-size: .8rem; }
    .status { display: inline-flex; align-items: center; border-radius: 999px; padding: 3px 9px; font-size: .72rem; font-weight: 700; }
    .status.info { background: var(--blue-soft); color: var(--blue-text); }
    .status.action { background: var(--brand-soft); color: var(--brand-d); }
    .status.success { background: var(--green-soft); color: var(--green-text); }
    .status.warning { background: var(--amber-soft); color: var(--amber-text); }
    .status.urgent { background: var(--coral-soft); color: var(--coral-text); }
    .actions { display: flex; justify-content: flex-end; gap: 18px; margin-top: 9px; }
    .actions button, .actions a { display: inline-flex; align-items: center; gap: 5px; padding: 0; border: 0; background: transparent; color: var(--brand-d); font-size: .8rem; font-weight: 600; }
    .empty { padding: 56px 24px; }
    .empty-icon { width: 54px; height: 54px; display: grid; place-items: center; margin: 0 auto 12px; border-radius: 17px; background: var(--brand-soft); color: var(--brand-d); }
    .empty p { margin-top: 5px; color: var(--muted); }
    @media (max-width: 600px) {
      .page-head { align-items: flex-start; }
      .page-head .btn { padding: 0 10px; font-size: .8rem; }
      .notification-list li { padding: 14px 12px; gap: 10px; }
    }
  `]
})
export class NotificationsComponent {
  feed = inject(NotificationsService);
  filter = signal<NotificationFilter>('all');

  filters: { value: NotificationFilter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'unread', label: 'Unread' },
    { value: 'urgent', label: 'Urgent' }
  ];

  filtered = computed(() => {
    const items = this.feed.items();
    switch (this.filter()) {
      case 'unread': return items.filter(item => item.unread);
      case 'urgent': return items.filter(item => item.urgent);
      default: return items;
    }
  });

  markRead(item: AppNotification) { this.feed.markRead(item.id); }
}
