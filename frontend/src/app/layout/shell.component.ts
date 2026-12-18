import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { AdminApi } from '../core/api';
import { canShowDemoRequests } from '../core/config';
import { MyDashboard, Role } from '../core/models';
import { AvatarComponent } from '../shared/avatar.component';
import { IconComponent } from '../shared/icon.component';

interface NavItem { label: string; path: string; icon: string; roles: Role[]; badge?: 'approvals' | 'assigned'; }

const NAV: NavItem[] = [
  { label: 'Dashboard', path: '/admin/dashboard', icon: 'grid', roles: ['Admin'] },
  { label: 'My requests', path: '/my-requests', icon: 'inbox', roles: ['Requester', 'HR Manager', 'Admin'] },
  { label: 'New request', path: '/new', icon: 'plus', roles: ['Requester', 'HR Manager', 'Admin'] },
  { label: 'Assigned to me', path: '/assigned', icon: 'list', roles: ['Assignee'], badge: 'assigned' },
  { label: 'Pending approvals', path: '/approvals', icon: 'shield', roles: ['HR Manager', 'Admin'], badge: 'approvals' },
  { label: 'All requests', path: '/admin/requests', icon: 'list', roles: ['Admin'] },
  { label: 'Users', path: '/admin/users', icon: 'users', roles: ['Admin'] },
  { label: 'Request types', path: '/admin/subcategories', icon: 'tag', roles: ['Admin'] },
  { label: 'Activity log', path: '/admin/activity', icon: 'pulse', roles: ['Admin'] }
];

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent, AvatarComponent],
  template: `
    <div class="layout" [class.open]="drawer()">
      <aside class="side" data-testid="sidebar">
        <a class="brand" routerLink="/" aria-label="HR HelpDesk home">
          <span class="mark"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round"><path d="M7 5v14M17 5v14M7 12h10"/></svg></span>
          <span class="name">HR HelpDesk</span>
        </a>
        <nav>
          @for (item of items(); track item.path) {
            <a [routerLink]="item.path" routerLinkActive="active" (click)="drawer.set(false)" [attr.data-testid]="'nav-' + item.path.replaceAll('/', '-').slice(1)">
              <app-icon [name]="item.icon" />
              <span>{{ item.label }}</span>
              @if (badgeFor(item); as b) { <span class="count">{{ b }}</span> }
            </a>
          }
        </nav>
        <div class="who">
          <app-avatar [name]="auth.user()!.fullName" [size]="34" />
          <div class="meta">
            <strong>{{ auth.user()!.fullName }}</strong>
            <span>{{ auth.user()!.role }}</span>
          </div>
        </div>
      </aside>
      <div class="scrim" (click)="drawer.set(false)"></div>

      <div class="main">
        <header class="top">
          <button class="btn ghost sm menu" type="button" (click)="drawer.set(true)" aria-label="Open menu" data-testid="menu-button"><app-icon name="menu" [size]="20" /></button>
          <form class="find" (submit)="find($event, q.value)">
            <app-icon name="search" [size]="16" />
            <input #q type="search" placeholder="Find a request by reference or title" aria-label="Search requests" data-testid="global-search" />
          </form>
          <span class="spacer"></span>
          <button class="btn sm" type="button" (click)="auth.logout()" data-testid="logout-button"><app-icon name="logout" [size]="16" />Sign out</button>
        </header>
        <main><router-outlet /></main>
      </div>
    </div>`,
  styles: [`
    .layout { display: grid; grid-template-columns: 252px 1fr; min-height: 100vh; }
    .side { background: var(--ink); color: #cfe0e2; display: flex; flex-direction: column; padding: 18px 14px; position: sticky; top: 0; height: 100vh; }
    .brand { display: flex; align-items: center; gap: 10px; padding: 4px 8px 22px; color: #fff; text-decoration: none; }
    .mark { width: 34px; height: 34px; border-radius: 10px; background: var(--brand); display: grid; place-items: center; }
    .name { font-family: var(--font-head); font-weight: 700; font-size: 1.15rem; letter-spacing: -.01em; }
    nav { display: flex; flex-direction: column; gap: 3px; flex: 1; overflow: auto; }
    nav a { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 10px; color: #b9cfd2; font-weight: 500; text-decoration: none; transition: background .15s, color .15s; }
    nav a:hover { background: var(--ink-2); color: #fff; }
    nav a.active { background: var(--brand); color: #fff; }
    .count { margin-left: auto; background: var(--coral); color: #fff; font-size: .74rem; font-weight: 700; border-radius: 999px; padding: 1px 8px; }
    .who { display: flex; align-items: center; gap: 10px; padding: 12px 8px 4px; border-top: 1px solid var(--ink-3); margin-top: 10px; }
    .meta { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
    .meta strong { color: #fff; font-size: .9rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .meta span { font-size: .78rem; color: #8fb0b4; }
    .main { min-width: 0; display: flex; flex-direction: column; }
    .top { display: flex; align-items: center; gap: 12px; padding: 12px 32px; background: rgba(241,245,246,.85); backdrop-filter: blur(8px); position: sticky; top: 0; z-index: 10; border-bottom: 1px solid var(--line); }
    .find { position: relative; width: min(420px, 100%); app-icon { position: absolute; left: 12px; top: 12px; color: var(--faint); } input { padding-left: 36px; } }
    .menu, .scrim { display: none; }
    @media (max-width: 900px) {
      .layout { grid-template-columns: 1fr; }
      .side { position: fixed; z-index: 40; width: 270px; transform: translateX(-100%); transition: transform .2s; }
      .open .side { transform: none; }
      .open .scrim { display: block; position: fixed; inset: 0; background: rgba(13,42,46,.45); z-index: 30; }
      .menu { display: inline-flex; }
      .top { padding: 10px 14px; }
    }
  `]
})
export class ShellComponent {
  auth = inject(AuthService);
  private router = inject(Router);
  private api = inject(AdminApi);
  private destroyRef = inject(DestroyRef);

  drawer = signal(false);
  stats = signal<MyDashboard | null>(null);

  items = computed(() => NAV.filter(n => this.auth.hasRole(...n.roles)));

  constructor() {
    this.refresh();
    this.router.events.pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refresh());
  }

  badgeFor(item: NavItem): number | null {
    const s = this.stats();
    if (!s || !item.badge) return null;
    const n = item.badge === 'approvals' ? s.waitingApproval : s.open;
    return n > 0 ? n : null;
  }

  find(ev: Event, term: string) {
    ev.preventDefault();
    const path = this.auth.role() === 'Assignee' ? '/assigned' : this.auth.role() === 'Admin' ? '/admin/requests' : '/my-requests';
    this.router.navigate([path], { queryParams: { search: term.trim() || null } });
  }

  private refresh() {
    if (!canShowDemoRequests(this.auth.role())) return;
    this.api.myDashboard().subscribe({ next: s => this.stats.set(s), error: () => undefined });
  }
}
