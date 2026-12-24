import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminApi } from '../../core/api';
import { AuthService } from '../../core/auth.service';
import { canShowDemoRequests, DEMO_REQUEST_ERROR } from '../../core/config';
import { toApiError } from '../../core/http';
import { AdminDashboard, RequestStatus, SubCategory } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';

const STATUS_COLOR: Record<string, string> = {
  'New': 'var(--blue)', 'In progress': 'var(--brand)', 'Blocked': 'var(--amber)', 'Waiting for approval': 'var(--violet)', 'Resolved': 'var(--green)', 'Reopened': 'var(--coral)'
};
const PRIORITY_COLOR: Record<string, string> = { Critical: 'var(--coral)', High: 'var(--coral-text)', Medium: 'var(--amber)', Low: 'var(--faint)' };

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, IconComponent, AvatarComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div><h1 data-testid="dashboard-heading">Hello, {{ firstName }}</h1><p>Here is what needs attention across HR today.</p></div>
        <button class="btn" type="button" (click)="load()" [disabled]="loading()">
          @if (loading()) { <span class="skeleton" style="width:54px;height:12px"></span> } @else { <app-icon name="refresh" [size]="16" />Refresh }
        </button>
      </div>

      @if (error()) {
        <div class="card empty"><span class="empty-mark" style="background:var(--coral-soft);color:var(--coral-text)"><app-icon name="alert" [size]="26" /></span><h3>We could not load requests</h3><p>{{ error() }}</p><button class="btn" (click)="load()">Try again</button></div>
      } @else if (!d()) {
        <div class="tiles">@for (i of [1,2,3,4,5]; track i) { <div class="card card-pad"><div class="skeleton" style="height:56px"></div></div> }</div>
      } @else {
        @let s = d()!;
        <div class="tiles" [class.refreshing]="refreshing()" aria-live="polite" data-testid="dashboard-tiles">
          <a class="card tile warn" [class.zero]="s.unassigned === 0" routerLink="/admin/requests" [queryParams]="{ unassigned: true }" data-testid="tile-unassigned">
            <span class="n">{{ s.unassigned }}</span><span class="l">Unassigned</span><span class="h">Nobody available or not yet picked up</span></a>
          <a class="card tile violet" routerLink="/admin/requests" [queryParams]="{ waitingApproval: true }" data-testid="tile-waiting">
            <span class="n">{{ s.waitingApproval }}</span><span class="l">Waiting for approval</span><span class="h">With the Manager</span></a>
          <a class="card tile warn" [class.zero]="s.overdue === 0" routerLink="/admin/requests" [queryParams]="{ overdue: true }" data-testid="tile-overdue">
            <span class="n">{{ s.overdue }}</span><span class="l">Overdue</span><span class="h">Past the working-day deadline</span></a>
          <a class="card tile" routerLink="/admin/requests" [queryParams]="{ unresolved: true }" data-testid="tile-unresolved">
            <span class="n">{{ s.unresolved }}</span><span class="l">Unresolved</span><span class="h">Open across all types</span></a>
          <a class="card tile ok" routerLink="/admin/requests" [queryParams]="{ status: 'Resolved' }" data-testid="tile-resolved">
            <span class="n">{{ s.resolved }}</span><span class="l">Resolved</span><span class="h">Out of {{ s.total }} total</span></a>
        </div>

        <div class="cols">
          <section class="card card-pad stack">
            <div class="row"><h2>Last 14 days</h2><span class="spacer"></span>
              <span class="lg"><i style="background:var(--brand)"></i>Raised</span><span class="lg"><i style="background:var(--chart-resolved)"></i>Resolved</span></div>
            <div class="trend-wrap" (mouseleave)="hoveredTrend.set(null)">
            <svg viewBox="0 0 560 190" class="trend" role="img" aria-label="Requests raised and resolved over the last 14 days">
              @for (g of grid(); track g.y) { <line x1="28" [attr.y1]="g.y" x2="556" [attr.y2]="g.y" stroke="var(--chart-grid)" /><text x="22" [attr.y]="g.y + 4" text-anchor="end" font-size="10" fill="var(--chart-label)">{{ g.v }}</text> }
              @for (b of bars(); track b.date) {
                <g class="chart-day" tabindex="0" [attr.aria-label]="b.date + ': ' + b.created + ' raised, ' + b.resolved + ' resolved'"
                  (mouseenter)="hoverTrend(b)" (focus)="hoverTrend(b)" (blur)="hoveredTrend.set(null)">
                  <rect [attr.x]="b.x" [attr.y]="b.cy" width="12" [attr.height]="b.ch" rx="5" fill="var(--brand)"></rect>
                  <rect [attr.x]="b.x + 14" [attr.y]="b.ry" width="12" [attr.height]="b.rh" rx="5" fill="var(--chart-resolved)"></rect>
                </g>
                <text [attr.x]="b.x + 13" y="184" text-anchor="middle" font-size="9.5" fill="var(--chart-label)">{{ b.label }}</text>
              }
            </svg>
            @if (hoveredTrend(); as day) {
              <div class="trend-tooltip" role="status">
                <strong>{{ day.date }}</strong>
                <span><i class="raised"></i>{{ day.created }} raised</span>
                <span><i class="resolved"></i>{{ day.resolved }} resolved</span>
              </div>
            }
            </div>
          </section>

          <section class="card card-pad stack">
            <h2>By status</h2>
            <div class="stackbar" aria-label="Requests by status">
              @for (x of s.byStatus; track x.label) {
                <a [routerLink]="['/admin/requests']" [queryParams]="{ status: statusParam(x.label) }" [style.flex]="x.count" [style.background]="statusColor(x.label)" [title]="x.label + ': ' + x.count + ' (' + share(x.count, s.total) + '%)'"></a>
              }
            </div>
            <ul class="legend">@for (x of s.byStatus; track x.label) {
              <li><a [routerLink]="['/admin/requests']" [queryParams]="{ status: statusParam(x.label) }" [title]="'Filter requests by ' + x.label">
                <i [style.background]="statusColor(x.label)"></i>{{ x.label }}<b>{{ x.count }}</b><small>{{ share(x.count, s.total) }}%</small>
              </a></li>
            }</ul>
            <h3 style="margin-top:8px">By priority</h3>
            @for (x of s.byPriority; track x.label) {
              <a class="bar interactive-bar" [routerLink]="['/admin/requests']" [queryParams]="{ priority: x.label }" [title]="'Filter requests by ' + x.label + ' priority'">
                <span class="bl">{{ x.label }}</span><div class="bt"><span [style.width.%]="pct(x.count, maxPriority())" [style.background]="priorityColor(x.label)"></span></div><b>{{ x.count }}</b><small>{{ share(x.count, s.total) }}%</small>
              </a>
            }
          </section>
        </div>

        <div class="cols">
          <section class="card card-pad stack">
            <h2>Volume by request type</h2>
            <p class="muted small" style="margin-top:-8px">Counts only. Confidential types never show any content.</p>
            @for (x of s.bySubCategory; track x.label) {
              @if (subcategoryId(x.label); as id) {
                <a class="bar interactive-bar" [routerLink]="['/admin/requests']" [queryParams]="{ subCategoryId: id }" [title]="'Filter requests by ' + x.label">
                  <span class="bl wide">{{ x.label }}</span><div class="bt"><span [style.width.%]="pct(x.count, maxSub())"></span></div><b>{{ x.count }}</b><small>{{ share(x.count, s.total) }}%</small>
                </a>
              } @else {
                <div class="bar"><span class="bl wide">{{ x.label }}</span><div class="bt"><span [style.width.%]="pct(x.count, maxSub())"></span></div><b>{{ x.count }}</b><small>{{ share(x.count, s.total) }}%</small></div>
              }
            }
          </section>

          <section class="card stack" style="gap:0">
            <div class="card-head"><h2>Team workload</h2></div>
            <div class="table-wrap">
              <table class="table" data-testid="workload-table">
                <thead><tr><th>Assignee</th><th>Open</th><th>Overdue</th><th>Resolved</th><th>Available</th></tr></thead>
                <tbody>
                  @for (a of s.byAssignee; track a.userId) {
                    <tr>
                      <td><span class="row" style="gap:8px;flex-wrap:nowrap"><app-avatar [name]="a.name" [size]="26" />{{ a.name }}</span></td>
                      <td><b>{{ a.open }}</b></td>
                      <td>
                        @if (a.overdue > 0) {
                          <a class="overdue-link" [routerLink]="['/admin/requests']" [queryParams]="{ assigneeId: a.userId, overdue: true }">{{ a.overdue }} overdue</a>
                        } @else { <span class="muted">0</span> }
                      </td>
                      <td>{{ a.resolved }}</td>
                      <td><label class="switch"><input type="checkbox" [checked]="a.isAvailable" (change)="toggle(a.userId, $event)" [attr.aria-label]="'Available: ' + a.name" [attr.data-testid]="'avail-' + a.userId" /><span></span></label></td>
                    </tr>
                  } @empty { <tr><td colspan="5" class="muted">No assignees yet.</td></tr> }
                </tbody>
              </table>
            </div>
          </section>
        </div>
      }
    </div>`,
  styles: [`
    .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 14px; }
    .tile { position: relative; padding: 18px; display: flex; flex-direction: column; gap: 2px; text-decoration: none !important; color: inherit; transition: transform .18s ease-out, box-shadow .18s ease-out, border-color .18s ease-out; border-top: 4px solid var(--ink); }
    .tile:hover { transform: translateY(-2px); border-color: var(--brand); box-shadow: var(--shadow-hover); }
    .tiles.refreshing .tile > * { opacity: .38; }
    .tiles.refreshing .tile::after { content: ''; position: absolute; top: 24px; left: 18px; width: 58%; height: 22px; border-radius: 6px; background: linear-gradient(90deg, var(--skeleton-base) 25%, var(--skeleton-highlight) 37%, var(--skeleton-base) 63%); background-size: 400% 100%; animation: shimmer 1.1s ease infinite; }
    .tile .n { font-family: var(--font-head); font-size: 2.3rem; font-weight: 700; line-height: 1; color: var(--ink); } .tile .l { font-weight: 600; margin-top: 6px; } .tile .h { font-size: .82rem; color: var(--muted); }
    .tile.warn { border-top-color: var(--coral); } .tile.warn:not(.zero) .n { color: var(--coral-text); } .tile.violet { border-top-color: var(--violet); } .tile.ok { border-top-color: var(--green); }
    .cols { display: grid; grid-template-columns: 1.3fr 1fr; gap: 16px; align-items: start; }
    .lg { display: inline-flex; align-items: center; gap: 6px; font-size: .82rem; color: var(--muted); margin-left: 10px; } .lg i, .legend i { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
    .trend-wrap { position: relative; } .trend { width: 100%; height: auto; } .chart-day { cursor: default; outline: none; } .chart-day rect { transition: opacity .16s ease-out; } .chart-day:hover rect, .chart-day:focus rect { opacity: .72; }
    .trend-tooltip { position: absolute; top: 8px; right: 8px; z-index: 1; display: grid; gap: 4px; min-width: 150px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface-2); color: var(--text); box-shadow: var(--shadow); font-size: .75rem; }
    .trend-tooltip strong { color: var(--ink); font-size: .78rem; } .trend-tooltip span { display: flex; align-items: center; gap: 7px; color: var(--muted); } .trend-tooltip i { width: 8px; height: 8px; border-radius: 3px; background: var(--brand); } .trend-tooltip i.resolved { background: var(--chart-resolved); }
    .stackbar { display: flex; height: 14px; border-radius: 8px; overflow: hidden; gap: 2px; background: var(--bar-track); } .stackbar a { min-width: 4px; transition: opacity .16s ease-out; } .stackbar:hover a:not(:hover) { opacity: .58; }
    .legend { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 6px 16px; font-size: .88rem; } .legend li a { display: flex; align-items: center; gap: 8px; color: var(--text); border-radius: 6px; transition: background .16s ease-out; } .legend li a:hover { background: var(--bg); text-decoration: none; } .legend i { width: 10px; height: 10px; border-radius: 3px; display: inline-block; } .legend b { margin-left: auto; } .legend small, .bar small { color: var(--muted); font-size: .7rem; }
    .bar { display: flex; align-items: center; gap: 10px; } .interactive-bar { color: inherit; border-radius: 7px; transition: background .16s ease-out, transform .16s ease-out; } .interactive-bar:hover { background: var(--bg); transform: translateX(2px); text-decoration: none; } .bl { width: 62px; font-size: .88rem; color: var(--muted); } .bl.wide { width: 190px; color: var(--text); } .bt { flex: 1; height: 10px; border-radius: 6px; background: var(--bar-track); overflow: hidden; } .bt span { display: block; height: 100%; background: var(--brand); border-radius: 6px; min-width: 3px; transition: width .2s ease-out, filter .16s ease-out; } .interactive-bar:hover .bt span { filter: brightness(.92); }
    .overdue-link { display: inline-flex; padding: 3px 8px; border-radius: 7px; background: var(--coral-soft); color: var(--coral-text); font-size: .78rem; font-weight: 700; white-space: nowrap; } .overdue-link:hover { background: var(--coral-hover); text-decoration: none; }
    .switch { position: relative; display: inline-block; width: 38px; height: 22px; } .switch input { opacity: 0; width: 0; height: 0; }
    .switch span { position: absolute; inset: 0; background: var(--line); border-radius: 22px; cursor: pointer; transition: .15s; } .switch span::before { content: ''; position: absolute; width: 16px; height: 16px; left: 3px; top: 3px; background: var(--surface-2); border-radius: 50%; transition: .15s; }
    .switch input:checked + span { background: var(--brand); } .switch input:checked + span::before { transform: translateX(16px); } .switch input:focus-visible + span { outline: 3px solid var(--focus-ring); outline-offset: 2px; }
    @media (max-width: 1000px) { .cols { grid-template-columns: 1fr; } .bl.wide { width: 130px; } }
  `]
})
export class DashboardComponent {
  private api = inject(AdminApi);
  private toast = inject(ToastService);
  private auth = inject(AuthService);
  firstName = (this.auth.user()?.fullName ?? '').split(' ')[0];

  d = signal<AdminDashboard | null>(null);
  error = signal('');
  loading = signal(false);
  refreshing = signal(false);
  subCategories = signal<SubCategory[]>([]);

  maxPriority = computed(() => Math.max(1, ...(this.d()?.byPriority.map(x => x.count) ?? [1])));
  maxSub = computed(() => Math.max(1, ...(this.d()?.bySubCategory.map(x => x.count) ?? [1])));
  hoveredTrend = signal<{ date: string; created: number; resolved: number } | null>(null);

  private trendMax = computed(() => {
    const m = Math.max(1, ...(this.d()?.trend.flatMap(t => [t.created, t.resolved]) ?? [1]));
    return m <= 4 ? 4 : Math.ceil(m / 2) * 2;
  });

  grid = computed(() => {
    const m = this.trendMax();
    return [0, 0.5, 1].map(f => ({ v: Math.round(m * f), y: 160 - f * 140 }));
  });

  bars = computed(() => {
    const m = this.trendMax();
    return (this.d()?.trend ?? []).map((t, i) => {
      const ch = (t.created / m) * 140, rh = (t.resolved / m) * 140;
      return {
        date: t.date, label: new Date(t.date + 'T00:00:00').getDate().toString(), x: 34 + i * 37.5,
        created: t.created, resolved: t.resolved, ch, rh, cy: 160 - ch, ry: 160 - rh
      };
    });
  });

  constructor() {
    this.api.subCategories().subscribe({
      next: categories => this.subCategories.set(categories),
      error: error => this.toast.error(toApiError(error).message)
    });
    this.load();
  }

  load() {
    this.error.set('');
    this.refreshing.set(!!this.d());
    this.loading.set(true);
    if (!canShowDemoRequests(this.auth.role())) {
      this.d.set(null);
      this.error.set(DEMO_REQUEST_ERROR);
      this.loading.set(false);
      this.refreshing.set(false);
      return;
    }

    this.api.dashboard().subscribe({
      next: d => { this.d.set(d); this.loading.set(false); this.refreshing.set(false); },
      error: e => { this.error.set(toApiError(e).message); this.loading.set(false); this.refreshing.set(false); }
    });
  }

  pct(n: number, max: number) { return (n / max) * 100; }
  hoverTrend(day: { date: string; created: number; resolved: number }) { this.hoveredTrend.set(day); }
  statusColor(l: string) { return STATUS_COLOR[l] ?? 'var(--faint)'; }
  priorityColor(l: string) { return PRIORITY_COLOR[l] ?? 'var(--faint)'; }
  share(count: number, total: number) { return total ? Math.round(count / total * 100) : 0; }
  statusParam(label: string): RequestStatus {
    const map: Record<string, RequestStatus> = {
      New: 'New', 'In progress': 'InProgress', Blocked: 'Blocked',
      'Waiting for approval': 'WaitingForApproval', Resolved: 'Resolved', Reopened: 'Reopened'
    };
    return map[label] ?? 'New';
  }
  subcategoryId(label: string) { return this.subCategories().find(item => item.name === label)?.id; }

  toggle(id: string, ev: Event) {
    const on = (ev.target as HTMLInputElement).checked;
    this.api.setAvailability(id, on).subscribe({
      next: () => this.toast.success(on ? 'Marked as available' : 'Marked as unavailable. New requests will skip them.'),
      error: e => { (ev.target as HTMLInputElement).checked = !on; this.toast.error(toApiError(e).message); }
    });
  }
}
