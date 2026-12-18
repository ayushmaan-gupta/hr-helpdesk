import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest, debounceTime } from 'rxjs';
import { AdminApi, RequestsApi } from '../../core/api';
import { AuthService } from '../../core/auth.service';
import { canShowDemoRequests, DEMO_REQUEST_ERROR } from '../../core/config';
import { slaText, STATUS_LABEL, PRIORITIES, STATUSES } from '../../core/labels';
import { toApiError } from '../../core/http';
import { MyDashboard, Paged, RequestListItem, RequestQuery, RequestStatus, SubCategory, UserLookup } from '../../core/models';
import { AvatarComponent } from '../../shared/avatar.component';
import { PriorityBadgeComponent, StatusBadgeComponent } from '../../shared/badges.component';
import { IconComponent } from '../../shared/icon.component';
import { PagerComponent } from '../../shared/pager.component';

type Scope = 'my' | 'assigned' | 'accessible';

@Component({
  selector: 'app-request-list',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, DatePipe, IconComponent, StatusBadgeComponent, PriorityBadgeComponent, AvatarComponent, PagerComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 data-testid="list-heading">{{ heading() }}</h1>
          <p>{{ sub() }}</p>
        </div>
        @if (auth.hasRole('Requester', 'Admin', 'HR Manager') && scope() === 'my') {
          <a class="btn primary" routerLink="/new" data-testid="new-request-button"><app-icon name="plus" />New request</a>
        }
      </div>

      @if (stats(); as s) {
        @if (scope() !== 'accessible' && (s.overdue > 0 || s.highPriority > 0 || s.blocked > 0)) {
          <div class="attention" data-testid="attention-strip">
            @if (s.overdue > 0) { <span class="chip coral"><app-icon name="clock" [size]="14" />{{ s.overdue }} overdue</span> }
            @if (s.highPriority > 0) { <span class="chip coral"><app-icon name="flag" [size]="14" />{{ s.highPriority }} high priority open</span> }
            @if (s.blocked > 0) { <span class="chip"><app-icon name="alert" [size]="14" />{{ s.blocked }} blocked</span> }
          </div>
        }
      }

      <div class="card">
        <div class="tabs" role="tablist">
          <button type="button" role="tab" [class.on]="!statusFilter()" (click)="setStatus('')" data-testid="tab-all">All</button>
          @for (s of tabs; track s) {
            <button type="button" role="tab" [class.on]="statusFilter() === s" (click)="setStatus(s)" [attr.data-testid]="'tab-' + s">{{ label[s] }}</button>
          }
        </div>

        <form class="filters" [formGroup]="form" data-testid="filters">
          <div class="field grow">
            <label for="f-search" class="sr-only">Search</label>
            <input id="f-search" type="search" formControlName="search" placeholder="Search by reference or title" data-testid="filter-search" />
          </div>
          <div class="field">
            <label for="f-sub" class="sr-only">Request type</label>
            <select id="f-sub" formControlName="subCategoryId" data-testid="filter-subcategory">
              <option value="">All types</option>
              @for (s of subs(); track s.id) { <option [value]="s.id">{{ s.name }}</option> }
            </select>
          </div>
          <div class="field">
            <label for="f-pr" class="sr-only">Priority</label>
            <select id="f-pr" formControlName="priority" data-testid="filter-priority">
              <option value="">Any priority</option>
              @for (p of priorities; track p) { <option [value]="p">{{ p }}</option> }
            </select>
          </div>
          <div class="field">
            <label for="f-from" class="sr-only">From date</label>
            <input id="f-from" type="date" formControlName="from" title="Created from" data-testid="filter-from" />
          </div>
          <div class="field">
            <label for="f-to" class="sr-only">To date</label>
            <input id="f-to" type="date" formControlName="to" title="Created until" data-testid="filter-to" />
          </div>
          @if (auth.hasRole('Admin') && scope() === 'accessible') {
            <div class="field">
              <label for="f-as" class="sr-only">Assignee</label>
              <select id="f-as" formControlName="assigneeId" data-testid="filter-assignee">
                <option value="">Any assignee</option>
                @for (a of assignees(); track a.id) { <option [value]="a.id">{{ a.fullName }}</option> }
              </select>
            </div>
            <label class="check small"><input type="checkbox" formControlName="unassigned" data-testid="filter-unassigned" />Unassigned</label>
            <label class="check small"><input type="checkbox" formControlName="overdue" data-testid="filter-overdue" />Overdue</label>
            <label class="check small"><input type="checkbox" formControlName="waitingApproval" data-testid="filter-waiting" />Waiting for approval</label>
          }
          @if (hasFilters()) { <button type="button" class="btn ghost sm" (click)="clear()" data-testid="clear-filters">Clear filters</button> }
        </form>

        @if (error()) {
          <div class="empty" data-testid="list-error">
            <span class="empty-mark" style="background:var(--coral-soft);color:var(--coral)"><app-icon name="alert" [size]="26" /></span>
            <h3>We could not load requests</h3><p>{{ error() }}</p>
            <button class="btn" type="button" (click)="load()" data-testid="retry-button"><app-icon name="refresh" [size]="16" />Try again</button>
          </div>
        } @else if (loading() && !data()) {
          <div class="sk" data-testid="list-loading">
            @for (i of [1,2,3,4,5]; track i) { <div class="skeleton" style="height:44px;margin:12px 16px"></div> }
          </div>
        } @else if (data(); as d) {
          @if (d.items.length === 0) {
            <div class="empty" data-testid="list-empty">
              <span class="empty-mark"><app-icon name="inbox" [size]="26" /></span>
              @if (hasFilters() || statusFilter()) {
                <h3>No requests match these filters</h3><p>Try removing a filter or searching with a different word.</p>
                <button class="btn" type="button" (click)="clear()">Clear filters</button>
              } @else if (scope() === 'my') {
                <h3>You have not raised a request yet</h3><p>Need a letter, a record change or help with a benefit? Start a request and HR will pick it up.</p>
                <a class="btn primary" routerLink="/new"><app-icon name="plus" />Raise your first request</a>
              } @else {
                <h3>Nothing here right now</h3><p>New work will appear as soon as it is assigned.</p>
              }
            </div>
          } @else {
            <div class="table-wrap" [class.dim]="loading()">
              <table class="table" data-testid="request-table">
                <thead>
                  <tr>
                    <th class="sortable" (click)="sort('reference')">Request</th>
                    <th>Type</th>
                    <th class="sortable" (click)="sort('priority')">Priority{{ arrow('priority') }}</th>
                    <th class="sortable" (click)="sort('status')">Status{{ arrow('status') }}</th>
                    <th>Assignee</th>
                    <th class="sortable" (click)="sort('due')">Due{{ arrow('due') }}</th>
                    <th class="sortable" (click)="sort('created')">Raised{{ arrow('created') }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of d.items; track r.id) {
                    <tr class="click" [class.hot]="r.isOverdue || r.priority === 'Critical'" (click)="open(r)" (keydown.enter)="open(r)" tabindex="0" [attr.data-testid]="'row-' + r.referenceNumber">
                      <td data-label="Request">
                        <div class="cell-title">@if (r.isConfidential) { <app-icon name="lock" [size]="14" /> }{{ r.title }}</div>
                        <div class="cell-sub">{{ r.referenceNumber }}@if (scope() !== 'my') { <span class="dot-sep"></span>{{ r.requesterName }} }</div>
                      </td>
                      <td data-label="Type">{{ r.subCategoryName }}</td>
                      <td data-label="Priority"><app-priority-badge [priority]="r.priority" /></td>
                      <td data-label="Status">
                        <app-status-badge [status]="r.status" />
                        @if (r.approvalStatus === 'Rejected') { <div class="cell-sub overdue">Rejected</div> }
                      </td>
                      <td data-label="Assignee">
                        @if (r.assigneeName) { <span class="row" style="gap:8px;flex-wrap:nowrap"><app-avatar [name]="r.assigneeName" [size]="24" />{{ r.assigneeName }}</span> }
                        @else { <span class="muted">Unassigned</span> }
                      </td>
                      <td data-label="Due" class="nowrap">
                        <span [class.overdue]="r.isOverdue">{{ sla(r) }}</span>
                        @if (r.dueAtUtc && r.status !== 'Resolved') { <div class="cell-sub">{{ r.dueAtUtc | date: 'd MMM' }}</div> }
                      </td>
                      <td data-label="Raised" class="nowrap muted">{{ r.createdAtUtc | date: 'd MMM y' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <app-pager [page]="d.page" [pageSize]="d.pageSize" [total]="d.total" (pageChange)="goTo($event)" />
          }
        }
      </div>
    </div>`,
  styles: [`
    .attention { display: flex; gap: 8px; flex-wrap: wrap; }
    .tabs { display: flex; gap: 4px; padding: 10px 12px 0; border-bottom: 1px solid var(--line-2); overflow-x: auto; }
    .tabs button { background: none; border: 0; padding: 10px 12px; font-weight: 600; color: var(--muted); border-bottom: 2px solid transparent; white-space: nowrap; }
    .tabs button:hover { color: var(--ink); } .tabs button.on { color: var(--brand-d); border-bottom-color: var(--brand); }
    .filters { display: flex; gap: 10px; padding: 14px 16px; flex-wrap: wrap; align-items: center; border-bottom: 1px solid var(--line-2); }
    .filters .field { width: 160px; } .filters .field.grow { flex: 1; min-width: 220px; width: auto; }
    tr.hot td:first-child { box-shadow: inset 3px 0 0 var(--coral); }
    .dim { opacity: .6; transition: opacity .15s; }
    tr:focus-visible { outline-offset: -3px; }
    @media (max-width: 900px) {
      .filters .field { width: calc(50% - 5px); } .filters .field.grow { width: 100%; }
      table.table thead { display: none; }
      table.table tr { display: block; padding: 12px 16px; border-bottom: 1px solid var(--line-2); }
      table.table td { display: flex; justify-content: space-between; gap: 12px; padding: 5px 0; border: 0; text-align: right; }
      table.table td::before { content: attr(data-label); color: var(--muted); font-size: .8rem; text-align: left; }
      table.table td:first-child { display: block; text-align: left; } table.table td:first-child::before { display: none; }
    }
  `]
})
export class RequestListComponent {
  auth = inject(AuthService);
  private api = inject(RequestsApi);
  private admin = inject(AdminApi);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private destroyRef = inject(DestroyRef);

  scope = signal<Scope>('my');
  heading = signal('Requests');
  sub = signal('');
  data = signal<Paged<RequestListItem> | null>(null);
  loading = signal(false);
  error = signal('');
  subs = signal<SubCategory[]>([]);
  assignees = signal<UserLookup[]>([]);
  stats = signal<MyDashboard | null>(null);
  statusFilter = signal<RequestStatus | ''>('');

  tabs = STATUSES.filter(s => s !== 'Reopened');
  label = STATUS_LABEL;
  priorities = PRIORITIES;
  sla = slaText;

  private page = 1;
  private pageSize = 10;
  private sortBy = 'created';
  private sortDir: 'asc' | 'desc' = 'desc';

  form = this.fb.nonNullable.group({
    search: '', subCategoryId: '', priority: '', from: '', to: '', assigneeId: '',
    unassigned: false, overdue: false, waitingApproval: false
  });

  constructor() {
    this.admin.subCategories().subscribe({ next: s => this.subs.set(s), error: () => undefined });
    if (canShowDemoRequests(this.auth.role()))
      this.admin.myDashboard().subscribe({ next: s => this.stats.set(s), error: () => undefined });
    if (this.auth.hasRole('Admin')) this.admin.assignees().subscribe({ next: a => this.assignees.set(a), error: () => undefined });

    combineLatest([this.route.data, this.route.queryParamMap]).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(([data, qp]) => {
      this.scope.set(data['scope'] as Scope);
      this.heading.set(data['heading']);
      this.sub.set(data['sub']);
      if (data['scope'] === 'assigned') { this.sortBy = 'priority'; this.sortDir = 'asc'; }
      this.statusFilter.set((qp.get('status') as RequestStatus) ?? '');
      this.form.patchValue({
        search: qp.get('search') ?? '',
        unassigned: qp.get('unassigned') === 'true',
        overdue: qp.get('overdue') === 'true',
        waitingApproval: qp.get('waitingApproval') === 'true'
      }, { emitEvent: false });
      this.page = 1;
      this.load();
    });

    this.form.valueChanges.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => { this.page = 1; this.load(); });
  }

  hasFilters() {
    const v = this.form.getRawValue();
    return !!(v.search || v.subCategoryId || v.priority || v.from || v.to || v.assigneeId || v.unassigned || v.overdue || v.waitingApproval);
  }

  query(): RequestQuery {
    const v = this.form.getRawValue();
    return {
      status: this.statusFilter(), search: v.search.trim(), subCategoryId: v.subCategoryId, priority: v.priority as RequestQuery['priority'],
      from: v.from ? new Date(v.from + 'T00:00:00').toISOString() : '',
      to: v.to ? new Date(v.to + 'T23:59:59').toISOString() : '',
      assigneeId: v.assigneeId, unassigned: v.unassigned, overdue: v.overdue, waitingApproval: v.waitingApproval,
      sortBy: this.sortBy, sortDir: this.sortDir, page: this.page, pageSize: this.pageSize
    };
  }

  load() {
    if (!canShowDemoRequests(this.auth.role())) {
      this.loading.set(false);
      this.error.set(DEMO_REQUEST_ERROR);
      return;
    }

    this.loading.set(true);
    this.error.set('');
    this.api.list(this.scope(), this.query()).subscribe({
      next: d => { this.data.set(d); this.loading.set(false); },
      error: e => { this.error.set(toApiError(e).message); this.loading.set(false); }
    });
  }

  setStatus(s: RequestStatus | '') { this.statusFilter.set(s); this.page = 1; this.load(); }
  goTo(p: number) { this.page = p; this.load(); }

  sort(by: string) {
    if (this.sortBy === by) this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
    else { this.sortBy = by; this.sortDir = by === 'priority' || by === 'due' ? 'asc' : 'desc'; }
    this.page = 1;
    this.load();
  }
  arrow(by: string) { return this.sortBy === by ? (this.sortDir === 'asc' ? ' ↑' : ' ↓') : ''; }

  clear() {
    this.form.reset({ search: '', subCategoryId: '', priority: '', from: '', to: '', assigneeId: '', unassigned: false, overdue: false, waitingApproval: false }, { emitEvent: false });
    this.statusFilter.set('');
    this.page = 1;
    this.router.navigate([], { queryParams: {}, replaceUrl: true });
    this.load();
  }

  open(r: RequestListItem) { this.router.navigate(['/requests', r.id]); }
}
