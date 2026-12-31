import { DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, HostListener, ViewChild, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest, debounceTime } from 'rxjs';
import { AdminApi, RequestsApi } from '../../core/api';
import { AuthService } from '../../core/auth.service';
import { canShowDemoRequests, DEMO_REQUEST_ERROR } from '../../core/config';
import { slaText, STATUS_LABEL, PRIORITIES, STATUSES } from '../../core/labels';
import { toApiError } from '../../core/http';
import { MyDashboard, Paged, RequestDetail, RequestListItem, RequestQuery, RequestStatus, SubCategory, UserLookup } from '../../core/models';
import { AvatarComponent } from '../../shared/avatar.component';
import { PriorityBadgeComponent, StatusBadgeComponent } from '../../shared/badges.component';
import { IconComponent } from '../../shared/icon.component';
import { PagerComponent } from '../../shared/pager.component';
import { AiEnhanceToolbarComponent, EnhanceRole, EnhanceTicketContext } from '../../shared/ai-enhance-toolbar.component';

type Scope = 'my' | 'assigned' | 'accessible';

@Component({
  selector: 'app-request-list',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, DatePipe, IconComponent, StatusBadgeComponent, PriorityBadgeComponent, AvatarComponent, PagerComponent, AiEnhanceToolbarComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 data-testid="list-heading">{{ heading() }}</h1>
          <p>{{ sub() }}</p>
        </div>
        @if (auth.hasRole('Requester', 'Admin', 'Manager') && scope() === 'my') {
          <a class="btn primary" routerLink="/new" data-testid="new-request-button"><app-icon name="plus" />New request</a>
        }
      </div>

      @if (stats(); as s) {
        @if (scope() !== 'accessible' && (s.overdue > 0 || s.highPriority > 0 || s.blocked > 0)) {
          <div class="attention" data-testid="attention-strip">
            @if (s.overdue > 0) {
              @if (scope() === 'my') { <button type="button" class="chip coral attention-filter" [class.selected]="form.controls.overdue.value" (click)="setAttentionFilter('overdue')"><app-icon name="clock" [size]="14" />{{ s.overdue }} overdue</button> }
              @else { <span class="chip coral"><app-icon name="clock" [size]="14" />{{ s.overdue }} overdue</span> }
            }
            @if (s.highPriority > 0) {
              @if (scope() === 'my') { <button type="button" class="chip coral attention-filter" [class.selected]="form.controls.highPriority.value" (click)="setAttentionFilter('high')"><app-icon name="flag" [size]="14" />{{ s.highPriority }} high priority open</button> }
              @else { <span class="chip coral"><app-icon name="flag" [size]="14" />{{ s.highPriority }} high priority open</span> }
            }
            @if (s.blocked > 0) {
              @if (scope() === 'my') { <button type="button" class="chip attention-filter" [class.selected]="statusFilter() === 'Blocked'" (click)="setAttentionFilter('blocked')"><app-icon name="alert" [size]="14" />{{ s.blocked }} blocked</button> }
              @else { <span class="chip"><app-icon name="alert" [size]="14" />{{ s.blocked }} blocked</span> }
            }
          </div>
        }
      }

      <div class="card request-card">
        <div class="tabs" role="tablist" aria-label="Filter requests by status">
          <button type="button" role="tab" [class.on]="!statusFilter()" [attr.aria-selected]="!statusFilter()" (click)="setStatus('')" data-testid="tab-all">All</button>
          @for (s of tabs; track s) {
            <button type="button" role="tab" [class.on]="statusFilter() === s" [attr.aria-selected]="statusFilter() === s" (click)="setStatus(s)" [attr.data-testid]="'tab-' + s">{{ label[s] }}</button>
          }
        </div>

        <form class="filters" [formGroup]="form" data-testid="filters">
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
            <label class="check small"><input type="checkbox" formControlName="unresolved" data-testid="filter-unresolved" />Unresolved</label>
          }
          @if (hasFilters()) { <button type="button" class="btn ghost sm" (click)="clear()" data-testid="clear-filters">Clear filters</button> }
        </form>

        @if (error()) {
          <div class="empty" data-testid="list-error">
            <span class="empty-mark" style="background:var(--coral-soft);color:var(--coral-text)"><app-icon name="alert" [size]="26" /></span>
            <h3>We could not load requests</h3><p>{{ error() }}</p>
            <button class="btn" type="button" (click)="load()" data-testid="retry-button"><app-icon name="refresh" [size]="16" />Try again</button>
          </div>
        } @else if (loading() && !data()) {
          <div class="sk" data-testid="list-loading">
            @for (i of [1,2,3,4,5]; track i) { <div class="skeleton" style="height:44px;margin:12px 16px"></div> }
          </div>
        } @else if (data(); as d) {
          <div class="results-bar" data-testid="results-summary">
            <strong>{{ d.total }} {{ d.total === 1 ? 'request' : 'requests' }}</strong>
            <span>
              @if (hasFilters() || statusFilter()) { Matching your filters }
              @else if (scope() === 'my') { Across your requests }
              @else if (scope() === 'assigned') { In your queue }
              @else { Across all requests }
            </span>
          </div>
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
              <table class="table request-table" [class.assignee-table]="scope() === 'assigned'" data-testid="request-table">
                <thead>
                  <tr>
                    <th scope="col" [attr.aria-sort]="sortBy === 'reference' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'">
                      <button class="sort-trigger" type="button" (click)="sort('reference')">Request <span aria-hidden="true">{{ arrow('reference') }}</span></button>
                    </th>
                    <th scope="col">Type</th>
                    <th scope="col" [attr.aria-sort]="sortBy === 'priority' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'">
                      <button class="sort-trigger" type="button" (click)="sort('priority')">Priority <span aria-hidden="true">{{ arrow('priority') }}</span></button>
                    </th>
                    <th scope="col" [attr.aria-sort]="sortBy === 'status' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'">
                      <button class="sort-trigger" type="button" (click)="sort('status')">Status <span aria-hidden="true">{{ arrow('status') }}</span></button>
                    </th>
                    <th scope="col">Assignee</th>
                    <th scope="col" [attr.aria-sort]="sortBy === 'due' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'">
                      <button class="sort-trigger" type="button" (click)="sort('due')">Due <span aria-hidden="true">{{ arrow('due') }}</span></button>
                    </th>
                    <th scope="col" [attr.aria-sort]="sortBy === 'created' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'">
                      <button class="sort-trigger" type="button" (click)="sort('created')">Raised <span aria-hidden="true">{{ arrow('created') }}</span></button>
                    </th>
                    @if (scope() !== 'assigned') { <th scope="col"><span class="sr-only">Quick actions</span></th> }
                  </tr>
                </thead>
                <tbody>
                  @for (r of d.items; track r.id) {
                    <tr class="click" [class.hot]="r.isOverdue || r.priority === 'Critical'" (click)="open(r)" (keydown.enter)="open(r)" tabindex="0" [attr.data-testid]="'row-' + r.referenceNumber">
                      <td data-label="Request">
                        <div class="cell-title">@if (r.isConfidential) {
                          @if (scope() === 'assigned') { <app-icon name="lock" [size]="14" /> }
                          @else { <span class="confidential-flag" title="Confidential request — visible only to authorized staff" aria-label="Confidential"><app-icon name="lock" [size]="13" /></span> }
                        }{{ r.title }}</div>
                        <div class="cell-sub request-meta"><span class="request-reference">{{ r.referenceNumber }}</span>@if (scope() !== 'my') { <span class="dot-sep"></span><span>{{ r.requesterName }}</span> }</div>
                      </td>
                      <td data-label="Type"><span class="type-name">{{ r.subCategoryName }}</span></td>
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
                      @if (scope() !== 'assigned') {
                        <td data-label="Actions" class="quick-actions-cell">
                          <div class="quick-actions">
                            <button type="button" (click)="$event.stopPropagation(); open(r)" [attr.aria-label]="'View ' + r.referenceNumber">View</button>
                          </div>
                        </td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <app-pager [page]="d.page" [pageSize]="d.pageSize" [total]="d.total" (pageChange)="goTo($event)" />
          }
        }
      </div>

      @if (detailOpen()) {
        <div class="drawer-backdrop" (click)="closeDetail()"></div>
        <aside class="detail-drawer" role="dialog" aria-modal="true" aria-label="Request details" data-testid="request-drawer">
          <header class="drawer-head">
            <div>
              @if (detail(); as selected) { <span class="drawer-ref">{{ selected.summary.referenceNumber }}</span><h2>{{ selected.summary.title }}</h2> }
              @else { <h2>Request details</h2> }
            </div>
            <button type="button" class="btn ghost sm" (click)="closeDetail()" aria-label="Close request details"><app-icon name="x" [size]="18" /></button>
          </header>
          <div class="drawer-body">
            @if (detailLoading()) {
              <div class="skeleton" style="height:84px"></div><div class="skeleton" style="height:180px"></div>
            } @else if (detailError()) {
              <div class="banner error" role="alert">{{ detailError() }}</div>
            } @else if (detail(); as selected) {
              <div class="drawer-summary">
                <app-status-badge [status]="selected.summary.status" />
                <app-priority-badge [priority]="selected.summary.priority" />
                <div class="drawer-owner"><span class="muted small">Assigned owner</span><strong>{{ selected.summary.assigneeName ?? 'Not assigned yet' }}</strong></div>
                <div class="drawer-owner"><span class="muted small">SLA countdown</span><strong [class.overdue]="selected.summary.isOverdue">{{ sla(selected.summary) }}</strong></div>
              </div>
              <section class="drawer-section">
                <h3>Ticket timeline</h3>
                <ol class="drawer-timeline">
                  @for (event of selected.statusHistory; track event.id) {
                    <li><span class="timeline-dot"></span><div><strong>{{ label[event.newStatus] }}</strong><p>{{ event.changedByName }}@if (event.reason) { · {{ event.reason }} }</p><time>{{ event.createdAtUtc | date:'d MMM y, h:mm a' }}</time></div></li>
                  } @empty { <li><span class="timeline-dot"></span><div><strong>{{ label[selected.summary.status] }}</strong><p>Current request status</p></div></li> }
                </ol>
              </section>
              <section class="drawer-section">
                <h3>Recent conversation</h3>
                @for (comment of selected.comments.slice(-3); track comment.id) {
                  <article class="drawer-comment"><strong>{{ comment.authorName }}</strong><time>{{ comment.createdAtUtc | date:'d MMM, h:mm a' }}</time><p>{{ comment.content }}</p></article>
                } @empty { <p class="muted small">No messages yet.</p> }
              </section>
              @if (selected.permissions.canComment) {
                <form class="drawer-comment-form" [formGroup]="quickComment" (ngSubmit)="sendQuickComment(selected)">
                  <label for="quick-comment">Add a comment</label>
                  <textarea #quickCommentInput id="quick-comment" rows="3" formControlName="content" placeholder="Write a message…" aria-label="Message" data-testid="drawer-comment" (input)="onQuickDraftInput($event)" (keydown)="onQuickCommentKeydown($event)"></textarea>
                  @if (quickEnhancedUndo() !== null) {
                    <button class="enhanced-undo" type="button" (click)="undoQuickEnhancement()">Enhanced · Undo</button>
                  }
                  <div class="row">
                    <span class="spacer"></span>
                    @if (auth.role() === 'Requester' || auth.role() === 'Assignee') {
                      <app-ai-enhance-toolbar [draft]="quickComment.controls.content.value" [role]="enhanceRole()"
                        [ticketContext]="enhanceContext(selected)" (useEnhancedText)="useQuickEnhancedDraft($event)" />
                    }
                    <button class="btn primary sm" type="submit" [disabled]="!quickComment.value.content?.trim() || detailCommentBusy()"><app-icon name="send" [size]="15" />Send comment</button>
                  </div>
                </form>
              }
            }
          </div>
        </aside>
      }
    </div>`,
  styles: [`
    .attention { display: flex; gap: 8px; flex-wrap: wrap; }
    .attention-filter { border: 0; cursor: pointer; transition: background .16s ease-out, box-shadow .16s ease-out, transform .16s ease-out; }
    .attention-filter:hover { transform: translateY(-1px); box-shadow: var(--shadow-soft); }
    .attention-filter.selected { box-shadow: 0 0 0 2px color-mix(in srgb, var(--brand) 35%, transparent); }
    .request-card { overflow: hidden; }
    .tabs { display: flex; gap: 4px; padding: 10px 12px 0; border-bottom: 1px solid var(--line-2); overflow-x: auto; scrollbar-width: thin; }
    .tabs button { background: none; border: 0; border-bottom: 2px solid transparent; border-radius: 8px 8px 0 0; padding: 10px 12px; font-weight: 600; color: var(--muted); white-space: nowrap; transition: background .16s ease-out, color .16s ease-out, border-color .16s ease-out; }
    .tabs button:hover { color: var(--ink); background: var(--bg); } .tabs button.on { color: var(--brand-d); background: var(--brand-soft); border-bottom-color: var(--brand); }
    .filters { display: flex; gap: 10px; padding: 14px 16px; flex-wrap: wrap; align-items: center; border-bottom: 1px solid var(--line-2); background: var(--surface-2); }
    .filters .field { width: 160px; }
    .results-bar { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 11px 16px; color: var(--muted); font-size: .86rem; border-bottom: 1px solid var(--line-2); }
    .results-bar strong { color: var(--ink); font-size: .9rem; }
    .request-table { min-width: 1000px; }
    .request-table.assignee-table { min-width: 940px; }
    .request-table tbody tr { transition: background .15s; }
    .request-table tbody tr:hover td { background: var(--row-hover); }
    .request-table tbody tr.hot td:first-child { box-shadow: inset 3px 0 0 var(--coral); }
    .sort-trigger { display: inline-flex; gap: 4px; align-items: center; border: 0; padding: 3px 0; background: transparent; color: inherit; font: inherit; font-weight: inherit; text-align: left; }
    .sort-trigger:hover { color: var(--ink); }
    .cell-title { max-width: 300px; line-height: 1.35; }
    .request-meta { display: flex; align-items: center; gap: 2px; margin-top: 4px; }
    .request-reference { font-variant-numeric: tabular-nums; font-weight: 600; letter-spacing: .01em; }
    .type-name { display: inline-block; max-width: 190px; color: var(--ink-2); line-height: 1.35; }
    .confidential-flag { display: inline-grid; place-items: center; width: 22px; height: 22px; flex: none; border-radius: 7px; color: var(--violet-text); background: var(--violet-soft); vertical-align: middle; }
    .quick-actions-cell { width: 1%; }
    .quick-actions { display: flex; justify-content: flex-end; gap: 6px; opacity: 0; transform: translateX(4px); transition: opacity .16s ease-out, transform .16s ease-out; }
    .request-table tr:hover .quick-actions, .request-table tr:focus-within .quick-actions { opacity: 1; transform: none; }
    .quick-actions button { padding: 4px 7px; border: 0; border-radius: 6px; background: transparent; color: var(--brand-d); font-size: .75rem; font-weight: 700; }
    .quick-actions button:hover { background: var(--brand-soft); }
    .drawer-backdrop { position: fixed; inset: 0; z-index: 80; background: var(--overlay); animation: drawer-fade .18s ease-out; }
    .detail-drawer { position: fixed; z-index: 81; inset: 0 0 0 auto; display: flex; flex-direction: column; width: min(520px, 100vw); background: var(--surface); box-shadow: var(--shadow-drawer); animation: drawer-slide .2s ease-out; }
    .drawer-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 22px 24px 16px; border-bottom: 1px solid var(--line-2); }
    .drawer-head h2 { margin-top: 3px; font-size: 1.15rem; }
    .drawer-ref { color: var(--brand-d); font-size: .78rem; font-weight: 700; }
    .drawer-body { display: flex; flex-direction: column; gap: 20px; overflow-y: auto; padding: 20px 24px 28px; }
    .drawer-summary { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .drawer-owner { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; border: 1px solid var(--line-2); border-radius: 10px; }
    .drawer-owner strong { font-size: .88rem; }
    .drawer-section { display: flex; flex-direction: column; gap: 11px; }
    .drawer-section h3 { font-size: .95rem; }
    .drawer-timeline { display: flex; flex-direction: column; gap: 0; margin: 0; padding: 0; list-style: none; }
    .drawer-timeline li { position: relative; display: flex; gap: 12px; padding: 0 0 16px; }
    .drawer-timeline li:not(:last-child)::after { content: ''; position: absolute; top: 10px; bottom: 0; left: 4px; width: 1px; background: var(--line); }
    .timeline-dot { z-index: 1; width: 9px; height: 9px; flex: none; margin-top: 5px; border-radius: 50%; background: var(--brand); box-shadow: 0 0 0 3px var(--brand-soft); }
    .drawer-timeline strong, .drawer-comment strong { font-size: .84rem; color: var(--ink); }
    .drawer-timeline p, .drawer-comment p { margin: 2px 0; color: var(--muted); font-size: .8rem; }
    .drawer-timeline time, .drawer-comment time { color: var(--faint); font-size: .72rem; }
    .drawer-comment { padding: 10px 12px; border-radius: 9px; background: var(--bg); }
    .drawer-comment time { float: right; }
    .drawer-comment-form { position: relative; display: flex; flex-direction: column; gap: 9px; padding-top: 14px; border-top: 1px solid var(--line-2); }
    .drawer-comment-form label { font-size: .85rem; font-weight: 700; }
    .drawer-comment-form .row { justify-content: flex-end; }
    .enhanced-undo { align-self: flex-start; padding: 0; border: 0; background: transparent; color: var(--brand-d); font-size: .78rem; font-weight: 600; }
    .enhanced-undo:hover { text-decoration: underline; }
    @keyframes drawer-fade { from { opacity: 0; } to { opacity: 1; } }
    @keyframes drawer-slide { from { transform: translateX(18px); opacity: .7; } to { transform: none; opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .detail-drawer, .drawer-backdrop { animation: none; } }
    .dim { opacity: .6; transition: opacity .15s; }
    tr:focus-visible { outline-offset: -3px; }
    @media (max-width: 900px) {
      .request-table { min-width: 0; }
      .request-table.assignee-table { min-width: 0; }
      .request-table thead { display: none; }
      .request-table tbody { display: grid; gap: 10px; padding: 12px; }
      .request-table tr { display: grid; gap: 0; padding: 12px 14px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); box-shadow: var(--shadow); }
      .request-table tr.hot { border-color: var(--coral-border); }
      .request-table tr.hot td:first-child { box-shadow: none; }
      .request-table td { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 8px 0; border: 0; text-align: right; }
      .request-table td::before { content: attr(data-label); color: var(--muted); font-size: .78rem; font-weight: 600; text-align: left; }
      .request-table td:first-child { display: block; padding: 2px 0 12px; text-align: left; border-bottom: 1px solid var(--line-2); margin-bottom: 4px; }
      .request-table td:first-child::before { display: none; }
      .request-table .cell-title { max-width: none; font-size: 1rem; }
      .request-table .type-name { max-width: 65%; }
      .filters .field { width: calc(50% - 5px); }
    }
    @media (max-width: 520px) {
      .filters { padding: 12px; gap: 8px; }
      .filters .field { width: calc(50% - 4px); }
      .quick-actions { opacity: 1; transform: none; }
      .tabs { padding-left: 8px; }
      .tabs button { padding: 9px 10px; font-size: .88rem; }
      .results-bar { padding: 10px 12px; }
      .request-table tbody { padding: 10px; }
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
  detail = signal<RequestDetail | null>(null);
  detailOpen = signal(false);
  detailLoading = signal(false);
  detailError = signal('');
  detailCommentBusy = signal(false);
  quickComment = this.fb.nonNullable.group({ content: '' });
  quickEnhancedUndo = signal<string | null>(null);
  private quickEnhancedText = '';
  @ViewChild('quickCommentInput') quickCommentInput?: ElementRef<HTMLTextAreaElement>;
  @ViewChild(AiEnhanceToolbarComponent, { read: ElementRef }) enhanceToolbar?: ElementRef<HTMLElement>;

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
    unassigned: false, overdue: false, waitingApproval: false, unresolved: false, highPriority: false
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
        subCategoryId: qp.get('subCategoryId') ?? '',
        priority: qp.get('priority') ?? '',
        assigneeId: qp.get('assigneeId') ?? '',
        unassigned: qp.get('unassigned') === 'true',
        overdue: qp.get('overdue') === 'true',
        waitingApproval: qp.get('waitingApproval') === 'true',
        unresolved: qp.get('unresolved') === 'true',
        highPriority: qp.get('highPriority') === 'true'
      }, { emitEvent: false });
      this.page = 1;
      this.load();
    });

    this.form.valueChanges.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => { this.page = 1; this.load(); });
  }

  hasFilters() {
    const v = this.form.getRawValue();
    return !!(v.search || v.subCategoryId || v.priority || v.from || v.to || v.assigneeId || v.unassigned || v.overdue || v.waitingApproval || v.unresolved || v.highPriority);
  }

  query(): RequestQuery {
    const v = this.form.getRawValue();
    return {
      status: this.statusFilter(), search: v.search.trim(), subCategoryId: v.subCategoryId, priority: v.priority as RequestQuery['priority'],
      from: v.from ? new Date(v.from + 'T00:00:00').toISOString() : '',
      to: v.to ? new Date(v.to + 'T23:59:59').toISOString() : '',
      assigneeId: v.assigneeId, unassigned: v.unassigned, overdue: v.overdue, waitingApproval: v.waitingApproval, unresolved: v.unresolved, highPriority: v.highPriority,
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

  setAttentionFilter(kind: 'overdue' | 'high' | 'blocked') {
    const current = this.form.getRawValue();
    const active = kind === 'overdue' ? current.overdue
      : kind === 'high' ? current.highPriority
      : this.statusFilter() === 'Blocked';
    this.form.patchValue({
      search: '', subCategoryId: '', priority: '', from: '', to: '', assigneeId: '',
      unassigned: false, overdue: false, waitingApproval: false, unresolved: false, highPriority: false
    }, { emitEvent: false });
    this.statusFilter.set('');
    if (!active) {
      if (kind === 'overdue') this.form.controls.overdue.setValue(true, { emitEvent: false });
      if (kind === 'high') this.form.controls.highPriority.setValue(true, { emitEvent: false });
      if (kind === 'blocked') this.statusFilter.set('Blocked');
    }
    this.page = 1;
    this.load();
  }

  sort(by: string) {
    if (this.sortBy === by) this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
    else { this.sortBy = by; this.sortDir = by === 'priority' || by === 'due' ? 'asc' : 'desc'; }
    this.page = 1;
    this.load();
  }
  arrow(by: string) { return this.sortBy === by ? (this.sortDir === 'asc' ? ' ↑' : ' ↓') : ''; }

  clear() {
    this.form.reset({ search: '', subCategoryId: '', priority: '', from: '', to: '', assigneeId: '', unassigned: false, overdue: false, waitingApproval: false, unresolved: false, highPriority: false }, { emitEvent: false });
    this.statusFilter.set('');
    this.page = 1;
    this.router.navigate([], { queryParams: {}, replaceUrl: true });
    this.load();
  }

  open(r: RequestListItem) {
    if (this.scope() !== 'my') {
      this.router.navigate(['/requests', r.id]);
      return;
    }
    this.quickEnhancedUndo.set(null);
    this.detailOpen.set(true);
    this.detail.set(null);
    this.detailError.set('');
    this.detailLoading.set(true);
    this.api.get(r.id).subscribe({
      next: result => { this.detail.set(result); this.detailLoading.set(false); },
      error: error => { this.detailError.set(toApiError(error).message); this.detailLoading.set(false); }
    });
  }

  closeDetail() {
    this.detailOpen.set(false);
    this.detail.set(null);
    this.quickComment.reset({ content: '' });
    this.quickEnhancedUndo.set(null);
  }

  sendQuickComment(request: RequestDetail) {
    const content = this.quickComment.controls.content.value.trim();
    if (!content || this.detailCommentBusy()) return;
    this.quickEnhancedUndo.set(null);
    this.detailCommentBusy.set(true);
    this.api.comment(request.summary.id, content, false).subscribe({
      next: () => {
        this.quickComment.reset({ content: '' });
        this.api.get(request.summary.id).subscribe({
          next: updated => { this.detail.set(updated); this.detailCommentBusy.set(false); },
          error: error => { this.detailError.set(toApiError(error).message); this.detailCommentBusy.set(false); }
        });
      },
      error: error => { this.detailError.set(toApiError(error).message); this.detailCommentBusy.set(false); }
    });
  }

  enhanceRole(): EnhanceRole {
    return this.auth.role() === 'Assignee' ? 'assignee' : 'employee';
  }

  enhanceContext(request: RequestDetail): EnhanceTicketContext {
    const lastMessage = request.comments.filter(comment => !comment.isInternal).at(-1)?.content;
    return {
      referenceId: request.summary.referenceNumber,
      title: request.summary.title,
      status: STATUS_LABEL[request.summary.status],
      ...(lastMessage ? { lastMessage } : {})
    };
  }

  useQuickEnhancedDraft(text: string) {
    this.quickEnhancedUndo.set(this.quickComment.controls.content.value);
    this.quickEnhancedText = text;
    this.quickComment.controls.content.setValue(text);
    queueMicrotask(() => this.quickCommentInput?.nativeElement.focus());
  }

  undoQuickEnhancement() {
    const original = this.quickEnhancedUndo();
    if (original === null) return;
    this.quickComment.controls.content.setValue(original);
    this.quickEnhancedUndo.set(null);
    queueMicrotask(() => this.quickCommentInput?.nativeElement.focus());
  }

  onQuickDraftInput(event: Event) {
    const textarea = event.target as HTMLTextAreaElement;
    if (this.quickEnhancedUndo() !== null && textarea.value !== this.quickEnhancedText)
      this.quickEnhancedUndo.set(null);
  }

  onQuickCommentKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      const request = this.detail();
      if (request) this.sendQuickComment(request);
    }
  }

  @HostListener('document:keydown', ['$event'])
  closeDrawerOnEscape(event: KeyboardEvent) {
    if (event.key === 'Escape' && this.detailOpen()) {
      const toolbar = this.enhanceToolbar?.nativeElement;
      if (toolbar?.querySelector('[aria-expanded="true"], .preview, .notice')) return;
      this.closeDetail();
    }
  }
}
