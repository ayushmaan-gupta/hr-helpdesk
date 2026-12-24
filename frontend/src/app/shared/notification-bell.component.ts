import { Component, ElementRef, HostListener, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppNotification, NotificationsService } from '../core/notifications.service';
import { IconComponent } from './icon.component';

type NotificationFilter = 'all' | 'unread' | 'urgent';

@Component({
  selector: 'app-notification-bell',
  standalone: true,
  imports: [RouterLink, IconComponent],
  template: `
    <div class="notification-anchor">
      <button
        class="btn ghost sm notification-trigger"
        type="button"
        (click)="toggle()"
        [class.has-unread]="feed.unreadCount() > 0"
        [class.is-open]="open()"
        [attr.aria-expanded]="open()"
        aria-haspopup="dialog"
        aria-label="Notifications"
        data-testid="notifications-toggle">
        <app-icon class="bell-icon" name="bell" [size]="18" />
        @if (feed.unreadCount() > 0) {
          <span class="unread-badge">{{ badgeLabel() }}</span>
        }
      </button>

      <section
        class="popover card"
        [class.visible]="open()"
        [attr.aria-hidden]="!open()"
        [attr.inert]="open() ? null : ''"
        role="dialog"
        aria-label="Notifications"
        data-testid="notifications-popover">
        <header class="popover-header">
          <div class="title-row">
            <div>
              <h2>Notifications</h2>
              <p>Updates for {{ feed.roleLabel() }}</p>
            </div>
            <span class="unread-pill">{{ feed.unreadCount() }} unread</span>
          </div>
          <div class="header-actions">
            <button type="button" class="mark-all" (click)="feed.markAllRead()" [disabled]="feed.unreadCount() === 0">Mark all as read</button>
            <button type="button" class="btn ghost sm close-button" (click)="open.set(false)" aria-label="Close notifications">
              <app-icon name="x" [size]="16" />
            </button>
          </div>
        </header>

        <div class="filters" role="tablist" aria-label="Filter notifications">
          @for (option of filters; track option.value) {
            <button
              type="button"
              role="tab"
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
          <div class="notification-list" data-testid="notifications-list">
            @for (item of filtered(); track item.id) {
              <article class="notification-item" [class.unread]="item.unread" [class.urgent]="item.urgent">
                <span class="item-icon {{ item.tone }}"><app-icon [name]="item.icon" [size]="17" /></span>
                <div class="item-content">
                  <div class="item-heading">
                    <h3>{{ item.title }}</h3>
                    @if (item.unread) { <span class="unread-dot" aria-label="Unread"></span> }
                  </div>
                  <p class="description">{{ item.description }}</p>
                  <div class="item-meta">
                    <span class="status {{ item.tone }}">{{ item.status }}</span>
                    <time>{{ item.time }}</time>
                  </div>
                  <div class="item-actions">
                    @if (item.unread) {
                      <button type="button" (click)="markRead(item)" [attr.aria-label]="'Mark ' + item.title + ' as read'">
                        <app-icon name="check" [size]="13" />Mark as read
                      </button>
                    }
                    <a [routerLink]="item.route" (click)="openItem(item)">View</a>
                  </div>
                </div>
              </article>
            }
          </div>
        } @else {
          <div class="empty-state">
            <span class="empty-icon"><app-icon [name]="filter() === 'urgent' ? 'check' : 'bell'" [size]="22" /></span>
            <strong>{{ emptyTitle() }}</strong>
            <span>{{ emptyDescription() }}</span>
          </div>
        }

        <footer class="popover-footer">
          <a routerLink="/notifications" (click)="open.set(false)">View all notifications <app-icon name="right" [size]="14" /></a>
        </footer>
      </section>
    </div>
  `,
  styles: [`
    :host { display: block; flex: none; }
    .notification-anchor { position: relative; }
    .notification-trigger { position: relative; width: 40px; padding: 0; color: var(--ink); }
    .notification-trigger.is-open { background: var(--slate-soft); border-color: var(--line); }
    .bell-icon { transform-origin: 50% 12%; }
    .has-unread .bell-icon { animation: bell-ring .72s ease-out 1; }
    .unread-badge { position: absolute; top: -6px; right: -7px; min-width: 18px; height: 18px; padding: 0 4px; display: grid; place-items: center; border: 2px solid var(--surface); border-radius: 999px; background: var(--danger-bg); color: var(--danger-on); font-size: .65rem; line-height: 1; font-weight: 700; }
    .popover { position: absolute; z-index: 60; top: calc(100% + 10px); right: 0; width: min(390px, calc(100vw - 24px)); overflow: hidden; box-shadow: var(--shadow); opacity: 0; visibility: hidden; pointer-events: none; transform: translateY(-7px); transition: opacity .16s ease, transform .16s ease, visibility .16s; }
    .popover.visible { opacity: 1; visibility: visible; pointer-events: auto; transform: translateY(0); transition-delay: 0s; }
    .popover-header { padding: 16px 16px 12px; }
    .title-row, .header-actions { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .title-row h2 { font-size: 1.05rem; }
    .title-row p { margin-top: 2px; color: var(--muted); font-size: .8rem; }
    .unread-pill { padding: 3px 9px; border-radius: 999px; background: var(--brand-soft); color: var(--brand-d); font-size: .72rem; font-weight: 700; white-space: nowrap; }
    .header-actions { justify-content: flex-end; margin-top: 8px; }
    .mark-all, .item-actions button { padding: 2px 0; border: 0; background: transparent; color: var(--brand-d); font-size: .78rem; font-weight: 600; }
    .mark-all:disabled { color: var(--faint); cursor: default; }
    .close-button { width: 30px; height: 30px; padding: 0; }
    .filters { display: flex; gap: 4px; padding: 0 14px 10px; border-bottom: 1px solid var(--line-2); }
    .filters button { display: inline-flex; align-items: center; gap: 6px; border: 0; border-radius: 8px; padding: 6px 10px; background: transparent; color: var(--muted); font-size: .8rem; font-weight: 600; transition: background .15s, color .15s; }
    .filters button:hover { background: var(--bg); color: var(--ink); }
    .filters button.selected { background: var(--brand-soft); color: var(--brand-d); }
    .filter-count { min-width: 17px; padding: 0 4px; border-radius: 999px; background: var(--surface); font-size: .68rem; text-align: center; }
    .notification-list { max-height: 420px; overflow-y: auto; scrollbar-width: thin; scrollbar-color: var(--line) transparent; }
    .notification-item { display: flex; gap: 11px; padding: 13px 15px; border-bottom: 1px solid var(--line-2); transition: background .14s; }
    .notification-item:last-child { border-bottom: 0; }
    .notification-item:hover, .notification-item.unread { background: color-mix(in srgb, var(--brand) 5%, var(--surface)); }
    .notification-item.urgent.unread { background: color-mix(in srgb, var(--coral) 5%, var(--surface)); }
    .item-icon { width: 34px; height: 34px; display: grid; flex: none; place-items: center; border-radius: 50%; }
    .item-icon.info { background: var(--blue-soft); color: var(--blue-text); }
    .item-icon.action { background: var(--brand-soft); color: var(--brand-d); }
    .item-icon.success { background: var(--green-soft); color: var(--green-text); }
    .item-icon.warning { background: var(--amber-soft); color: var(--amber-text); }
    .item-icon.urgent { background: var(--coral-soft); color: var(--coral-text); }
    .item-content { min-width: 0; flex: 1; }
    .item-heading { display: flex; align-items: center; gap: 8px; }
    .item-heading h3 { flex: 1; min-width: 0; font-family: var(--font-body); font-size: .85rem; line-height: 1.3; }
    .unread-dot { width: 7px; height: 7px; flex: none; border-radius: 50%; background: var(--brand); }
    .description { margin-top: 4px; color: var(--muted); font-size: .78rem; line-height: 1.4; }
    .item-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 8px; }
    .item-meta time { color: var(--faint); font-size: .72rem; white-space: nowrap; }
    .status { display: inline-flex; align-items: center; border-radius: 999px; padding: 2px 8px; font-size: .68rem; line-height: 1.5; font-weight: 700; }
    .status.info { background: var(--blue-soft); color: var(--blue-text); }
    .status.action { background: var(--brand-soft); color: var(--brand-d); }
    .status.success { background: var(--green-soft); color: var(--green-text); }
    .status.warning { background: var(--amber-soft); color: var(--amber-text); }
    .status.urgent { background: var(--coral-soft); color: var(--coral-text); }
    .item-actions { display: flex; justify-content: flex-end; gap: 14px; max-height: 0; overflow: hidden; opacity: 0; transition: opacity .14s, max-height .14s, margin .14s; }
    .notification-item:hover .item-actions, .notification-item:focus-within .item-actions { max-height: 24px; margin-top: 7px; opacity: 1; }
    .item-actions button, .item-actions a { display: inline-flex; align-items: center; gap: 4px; font-size: .73rem; }
    .empty-state { min-height: 176px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 24px; color: var(--muted); text-align: center; }
    .empty-icon { width: 42px; height: 42px; display: grid; place-items: center; margin-bottom: 4px; border-radius: 14px; background: var(--brand-soft); color: var(--brand-d); }
    .empty-state strong { color: var(--ink); font-size: .88rem; }
    .empty-state span:last-child { font-size: .78rem; }
    .popover-footer { display: flex; justify-content: center; padding: 11px 14px; border-top: 1px solid var(--line-2); }
    .popover-footer a { display: inline-flex; align-items: center; gap: 5px; color: var(--brand-d); font-size: .8rem; font-weight: 700; }
    @keyframes bell-ring { 0%, 100% { transform: rotate(0); } 18% { transform: rotate(13deg); } 36% { transform: rotate(-11deg); } 54% { transform: rotate(7deg); } 72% { transform: rotate(-4deg); } }
    @media (max-width: 900px) {
      .popover { position: fixed; top: 62px; right: 12px; left: 12px; width: auto; max-height: calc(100dvh - 74px); }
      .notification-list { max-height: min(420px, calc(100dvh - 245px)); }
      .item-actions { max-height: 24px; margin-top: 7px; opacity: 1; }
    }
    @media (prefers-reduced-motion: reduce) { .has-unread .bell-icon { animation: none; } }
  `]
})
export class NotificationBellComponent {
  private host = inject(ElementRef<HTMLElement>);
  feed = inject(NotificationsService);
  open = signal(false);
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

  badgeLabel() {
    const count = this.feed.unreadCount();
    return count > 9 ? '9+' : count;
  }

  emptyTitle() {
    return this.filter() === 'urgent' ? 'No urgent notifications' : "You're all caught up!";
  }

  emptyDescription() {
    return this.filter() === 'urgent'
      ? 'There are no urgent updates for your role right now.'
      : 'New updates for your role will appear here.';
  }

  toggle() { this.open.update(value => !value); }

  markRead(item: AppNotification) { this.feed.markRead(item.id); }

  openItem(item: AppNotification) {
    this.feed.markRead(item.id);
    this.open.set(false);
  }

  @HostListener('document:click', ['$event'])
  closeOnOutsideClick(event: MouseEvent) {
    if (event.target instanceof Node && !this.host.nativeElement.contains(event.target)) this.open.set(false);
  }

  @HostListener('document:keydown', ['$event'])
  closeOnEscape(event: KeyboardEvent) {
    if (event.key === 'Escape') this.open.set(false);
  }
}
