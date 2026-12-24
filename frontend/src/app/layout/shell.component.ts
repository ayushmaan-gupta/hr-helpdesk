import { Component, DestroyRef, ElementRef, HostListener, ViewChild, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, distinctUntilChanged, filter, switchMap } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { AdminApi, RequestsApi } from '../core/api';
import { canShowDemoRequests } from '../core/config';
import { DashboardRefreshService } from '../core/dashboard-refresh.service';
import { STATUS_LABEL } from '../core/labels';
import { MyDashboard, RequestListItem, Role } from '../core/models';
import { toApiError } from '../core/http';
import { AvatarComponent } from '../shared/avatar.component';
import { IconComponent } from '../shared/icon.component';
import { NotificationBellComponent } from '../shared/notification-bell.component';
import { ThemeToggleComponent } from '../shared/theme-toggle.component';

interface NavItem { label: string; path: string; icon: string; roles: Role[]; badge?: 'approvals' | 'assigned'; }

const NAV: NavItem[] = [
  { label: 'Dashboard', path: '/admin/dashboard', icon: 'grid', roles: ['Admin'] },
  { label: 'My requests', path: '/my-requests', icon: 'inbox', roles: ['Requester', 'Manager', 'Admin'] },
  { label: 'New request', path: '/new', icon: 'plus', roles: ['Requester', 'Manager', 'Admin'] },
  { label: 'Assigned to me', path: '/assigned', icon: 'list', roles: ['Assignee'], badge: 'assigned' },
  { label: 'Pending approvals', path: '/approvals', icon: 'shield', roles: ['Manager', 'Admin'], badge: 'approvals' },
  { label: 'All requests', path: '/admin/requests', icon: 'list', roles: ['Admin'] },
  { label: 'Users', path: '/admin/users', icon: 'users', roles: ['Admin'] },
  { label: 'Request types', path: '/admin/subcategories', icon: 'tag', roles: ['Admin'] },
  { label: 'Activity log', path: '/admin/activity', icon: 'pulse', roles: ['Admin'] }
];

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent, AvatarComponent, NotificationBellComponent, ThemeToggleComponent],
  template: `
    <div class="layout" [class.open]="drawer()">
      <aside class="side" data-testid="sidebar">
        <a class="brand" [routerLink]="auth.landing()" aria-label="HR HelpDesk home">
          <span class="mark"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><path d="M7 5v14M17 5v14M7 12h10"/></svg></span>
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
          <form class="find" (submit)="find($event, q.value)" (click)="$event.stopPropagation()">
            <app-icon name="search" [size]="16" />
            <input #q type="search" placeholder="Find a request by reference or title" aria-label="Search requests" data-testid="global-search"
              (input)="searchPreview(q.value)" (focus)="searchPreview(q.value)" />
            <kbd>Ctrl K</kbd>
            @if (previewOpen()) {
              <section class="search-preview card" role="listbox" aria-label="Request search results" data-testid="search-preview">
                @if (previewError()) {
                  <p class="preview-message error">{{ previewError() }}</p>
                } @else if (previewLoading()) {
                  <p class="preview-message">Searching requests…</p>
                } @else if (previewItems().length) {
                  @for (item of previewItems(); track item.id) {
                    <a role="option" [routerLink]="['/requests', item.id]" (click)="previewOpen.set(false)">
                      <strong>{{ item.title }}</strong><span>{{ item.referenceNumber }} · {{ STATUS_LABEL[item.status] }}</span>
                    </a>
                  }
                  <button type="submit" class="preview-all">View all results</button>
                } @else {
                  <p class="preview-message">Type a request title or reference to search.</p>
                }
              </section>
            }
          </form>
          <span class="spacer"></span>
          <div class="top-actions">
            <app-theme-toggle />
            <app-notification-bell />
            <button class="btn sm" type="button" (click)="auth.logout()" data-testid="logout-button"><app-icon name="logout" [size]="16" />Sign out</button>
          </div>
        </header>
        <main><router-outlet /></main>
      </div>
    </div>`,
  styles: [`
    .layout { display: grid; grid-template-columns: 252px 1fr; min-height: 100vh; }
    .side { background: var(--sidebar-bg); color: var(--sidebar-copy); display: flex; flex-direction: column; padding: 18px 14px; position: sticky; top: 0; height: 100vh; border-right: 1px solid var(--sidebar-border); }
    .brand { display: flex; align-items: center; gap: 10px; padding: 4px 8px 22px; color: var(--sidebar-strong); text-decoration: none; }
    .mark { width: 34px; height: 34px; border-radius: 10px; background: var(--brand); color: var(--brand-on); display: grid; place-items: center; }
    .name { font-family: var(--font-head); font-weight: 700; font-size: 1.15rem; letter-spacing: -.01em; }
    nav { display: flex; flex-direction: column; gap: 3px; flex: 1; overflow: auto; }
    nav a { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 10px; color: var(--sidebar-copy); font-weight: 500; text-decoration: none; transition: background .15s, color .15s; }
    nav a:hover { background: var(--sidebar-hover); color: var(--sidebar-strong); }
    nav a.active { background: var(--brand); color: var(--brand-on); }
    .count { margin-left: auto; background: var(--coral); color: var(--brand-on); font-size: .74rem; font-weight: 700; border-radius: 999px; padding: 1px 8px; }
    .who { display: flex; align-items: center; gap: 10px; padding: 12px 8px 4px; border-top: 1px solid var(--sidebar-border); margin-top: 10px; }
    .meta { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
    .meta strong { color: var(--sidebar-strong); font-size: .9rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .meta span { font-size: .78rem; color: var(--sidebar-muted); }
    .main { min-width: 0; display: flex; flex-direction: column; }
    .top { display: flex; align-items: center; gap: 12px; padding: 12px 32px; background: var(--topbar-bg); backdrop-filter: blur(8px); position: sticky; top: 0; z-index: 10; border-bottom: 1px solid var(--line); }
    .top-actions { display: flex; align-items: center; gap: 8px; }
    .find { position: relative; width: min(420px, 100%); app-icon { position: absolute; left: 12px; top: 12px; color: var(--faint); } input { padding-left: 36px; padding-right: 68px; } }
    .find kbd { position: absolute; top: 9px; right: 9px; padding: 2px 6px; border: 1px solid var(--line); border-radius: 5px; background: var(--surface); color: var(--faint); font: 500 .68rem var(--font-body); }
    .search-preview { position: absolute; z-index: 70; top: calc(100% + 7px); left: 0; right: 0; overflow: hidden; padding: 5px; box-shadow: var(--shadow); }
    .search-preview a { display: flex; flex-direction: column; gap: 2px; padding: 9px 10px; border-radius: 7px; color: var(--ink); text-decoration: none; transition: background .16s ease-out; }
    .search-preview a:hover { background: var(--brand-soft); }
    .search-preview a strong { font-size: .85rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .search-preview a span, .preview-message { color: var(--muted); font-size: .76rem; }
    .preview-message { margin: 0; padding: 12px 10px; }
    .preview-message.error { color: var(--coral-text); }
    .preview-all { display: block; width: 100%; padding: 8px 10px; border: 0; border-top: 1px solid var(--line-2); background: transparent; color: var(--brand-d); text-align: left; font-size: .78rem; font-weight: 700; }
    .menu, .scrim { display: none; }
    @media (max-width: 900px) {
      .layout { grid-template-columns: 1fr; }
      .side { position: fixed; z-index: 40; width: 270px; transform: translateX(-100%); transition: transform .2s; }
      .open .side { transform: none; }
      .open .scrim { display: block; position: fixed; inset: 0; background: var(--overlay); z-index: 30; }
      .menu { display: inline-flex; }
      .top { padding: 10px 14px; }
      .find { width: min(420px, 100%); }
      .find kbd { display: none; }
    }
  `]
})
export class ShellComponent {
  auth = inject(AuthService);
  private router = inject(Router);
  private api = inject(AdminApi);
  private requests = inject(RequestsApi);
  private host = inject(ElementRef<HTMLElement>);
  private dashboardRefresh = inject(DashboardRefreshService);
  private destroyRef = inject(DestroyRef);
  @ViewChild('q') private searchInput?: ElementRef<HTMLInputElement>;

  drawer = signal(false);
  stats = signal<MyDashboard | null>(null);
  previewOpen = signal(false);
  previewLoading = signal(false);
  previewError = signal('');
  previewItems = signal<RequestListItem[]>([]);
  private searchTerms = new Subject<string>();
  protected readonly STATUS_LABEL = STATUS_LABEL;

  items = computed(() => NAV.filter(n => this.auth.hasRole(...n.roles)));

  constructor() {
    this.searchTerms.pipe(
      debounceTime(160),
      distinctUntilChanged(),
      switchMap(term => term ? this.requests.list(this.searchScope(), {
          search: term, page: 1, pageSize: 5, sortBy: 'created', sortDir: 'desc'
        }).pipe(catchError(error => {
          this.previewLoading.set(false);
          this.previewError.set(toApiError(error).message);
          return EMPTY;
        })) : EMPTY),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(result => {
      this.previewItems.set(result.items);
      this.previewLoading.set(false);
      this.previewError.set('');
    });
    this.refresh();
    this.router.events.pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refresh());
    this.dashboardRefresh.changes$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refresh());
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
    this.previewOpen.set(false);
    this.router.navigate([path], { queryParams: { search: term.trim() || null } });
  }

  searchPreview(value: string) {
    this.previewOpen.set(true);
    this.previewError.set('');
    const term = value.trim();
    if (term.length < 2) {
      this.previewItems.set([]);
      this.previewLoading.set(false);
      this.searchTerms.next('');
      return;
    }
    this.previewLoading.set(true);
    this.searchTerms.next(term);
  }

  @HostListener('document:keydown', ['$event'])
  focusGlobalSearch(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.searchInput?.nativeElement.focus();
    } else if (event.key === 'Escape') {
      this.previewOpen.set(false);
    }
  }

  @HostListener('document:click', ['$event'])
  closeSearchPreview(event: MouseEvent) {
    if (event.target instanceof Node && !this.host.nativeElement.querySelector('.find')?.contains(event.target))
      this.previewOpen.set(false);
  }

  private searchScope(): 'my' | 'assigned' | 'accessible' {
    if (this.auth.role() === 'Assignee') return 'assigned';
    if (this.auth.role() === 'Admin') return 'accessible';
    return 'my';
  }

  private refresh() {
    if (!canShowDemoRequests(this.auth.role())) return;
    this.api.myDashboard().subscribe({ next: s => this.stats.set(s), error: () => undefined });
  }
}
