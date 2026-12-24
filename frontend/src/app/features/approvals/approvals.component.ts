import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { RequestsApi } from '../../core/api';
import { AuthService } from '../../core/auth.service';
import { canShowDemoRequests, DEMO_REQUEST_ERROR } from '../../core/config';
import { DashboardRefreshService } from '../../core/dashboard-refresh.service';
import { toApiError } from '../../core/http';
import { DETAIL_LABEL, timeAgo } from '../../core/labels';
import { Paged, RequestDetail, RequestListItem } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { AvatarComponent } from '../../shared/avatar.component';
import { PriorityBadgeComponent } from '../../shared/badges.component';
import { IconComponent } from '../../shared/icon.component';
import { ModalComponent } from '../../shared/modal.component';
import { PagerComponent } from '../../shared/pager.component';

@Component({
  selector: 'app-approvals',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, DatePipe, IconComponent, AvatarComponent, PriorityBadgeComponent, ModalComponent, PagerComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div><h1 data-testid="approvals-heading">Pending approvals</h1><p>Letters and certificates are issued only after you approve them. Oldest first.</p></div>
        <button class="btn" type="button" (click)="load()"><app-icon name="refresh" [size]="16" />Refresh</button>
      </div>

      @if (error()) {
        <div class="card empty"><span class="empty-mark" style="background:var(--coral-soft);color:var(--coral-text)"><app-icon name="alert" [size]="26" /></span><h3>We could not load requests</h3><p>{{ error() }}</p><button class="btn" (click)="load()">Try again</button></div>
      } @else if (!data()) {
        <div class="list">@for (i of [1,2,3]; track i) { <div class="card card-pad"><div class="skeleton" style="height:70px"></div></div> }</div>
      } @else if (data()!.items.length === 0) {
        <div class="card empty" data-testid="approvals-empty"><span class="empty-mark"><app-icon name="check" [size]="26" /></span><h3>You are all caught up</h3><p>New letter requests that need a decision will show up here.</p></div>
      } @else {
        <div class="list" data-testid="approval-list">
          @for (r of data()!.items; track r.id) {
            <article class="card card-pad item" [attr.data-testid]="'approval-' + r.referenceNumber">
              <app-avatar [name]="r.requesterName" [size]="42" />
              <div class="main">
                <div class="row"><strong class="t">{{ r.title }}</strong><app-priority-badge [priority]="r.priority" /></div>
                <span class="muted small">{{ r.referenceNumber }}<span class="dot-sep"></span>{{ r.requesterName }}<span class="dot-sep"></span>waiting {{ age(r.createdAtUtc) }}</span>
              </div>
              <div class="row">
                <a class="btn ghost sm" [routerLink]="['/requests', r.id]">Open</a>
                <button class="btn primary sm" type="button" (click)="review(r)" [attr.data-testid]="'review-' + r.referenceNumber">Review</button>
              </div>
            </article>
          }
        </div>
        <div class="card"><app-pager [page]="data()!.page" [pageSize]="data()!.pageSize" [total]="data()!.total" (pageChange)="go($event)" /></div>
      }

      @if (current(); as c) {
        <app-modal title="Review request" [width]="600" (closed)="closeReview()">
          @if (!detail()) { <div class="skeleton" style="height:120px"></div> }
          @else {
            @let d = detail()!;
            <div class="stack">
              <div><span class="muted small">{{ d.summary.referenceNumber }}</span><h3 style="font-size:1.15rem">{{ d.summary.title }}</h3>
                <span class="muted small">Requested by {{ d.summary.requesterName }} on {{ d.summary.createdAtUtc | date: 'd MMM y' }}</span></div>
              <dl class="dl">
                @for (row of rows(); track row[0]) { <div><dt>{{ row[0] }}</dt><dd>{{ row[1] }}</dd></div> }
              </dl>
              <p class="desc">{{ d.description }}</p>
              @if (!d.permissions.canDecideApproval) { <div class="banner warn">You cannot decide on this request. It may already have a decision, or it is your own.</div> }
              @if (err()) { <div class="banner error" role="alert">{{ err() }}</div> }
              <form [formGroup]="form" class="field" [class.invalid]="form.controls.reason.invalid && form.controls.reason.touched">
                <label for="reason">Comment (required when rejecting)</label>
                <textarea id="reason" formControlName="reason" rows="3" data-testid="decision-reason"></textarea>
                @if (form.controls.reason.errors?.['server']) { <span class="error">{{ form.controls.reason.errors?.['server'] }}</span> }
              </form>
            </div>
          }
          <ng-container footer>
            @if (detail(); as dd) {
              <button class="btn danger" type="button" [disabled]="busy() || !dd.permissions.canDecideApproval" (click)="decide(false)" data-testid="decision-reject"><app-icon name="x" [size]="16" />Reject</button>
              <button class="btn primary" type="button" [disabled]="busy() || !dd.permissions.canDecideApproval" (click)="decide(true)" data-testid="decision-approve"><app-icon name="check" [size]="16" />Approve</button>
            }
          </ng-container>
        </app-modal>
      }
    </div>`,
  styles: [`
    .list { display: flex; flex-direction: column; gap: 12px; }
    .item { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; } .main { flex: 1; min-width: 220px; display: flex; flex-direction: column; gap: 3px; } .t { font-size: 1.02rem; color: var(--ink); }
    .dl { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 12px; margin: 0; padding: 12px 0; border-block: 1px solid var(--line-2); }
    .dl dt { font-size: .8rem; color: var(--muted); } .dl dd { margin: 2px 0 0; font-weight: 600; } .desc { white-space: pre-wrap; }
  `]
})
export class ApprovalsComponent {
  private api = inject(RequestsApi);
  private auth = inject(AuthService);
  private dashboardRefresh = inject(DashboardRefreshService);
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);

  data = signal<Paged<RequestListItem> | null>(null);
  error = signal('');
  current = signal<RequestListItem | null>(null);
  detail = signal<RequestDetail | null>(null);
  busy = signal(false);
  err = signal('');
  age = timeAgo;
  private page = 1;

  form = this.fb.nonNullable.group({ reason: ['', Validators.maxLength(1000)] });

  constructor() { this.load(); }

  load() {
    this.error.set('');
    if (!canShowDemoRequests(this.auth.role())) {
      this.error.set(DEMO_REQUEST_ERROR);
      return;
    }

    this.api.list('approvals', { page: this.page, pageSize: 10 }).subscribe({
      next: d => this.data.set(d),
      error: e => this.error.set(toApiError(e).message)
    });
  }

  go(p: number) { this.page = p; this.load(); }

  rows() {
    const det = this.detail()?.details ?? {};
    return Object.entries(det).filter(([, v]) => v).map(([k, v]) => [DETAIL_LABEL[k] ?? k, v] as [string, string]);
  }

  review(r: RequestListItem) {
    this.current.set(r); this.detail.set(null); this.err.set(''); this.form.reset();
    this.api.get(r.id).subscribe({ next: d => this.detail.set(d), error: e => { this.err.set(toApiError(e).message); } });
  }

  closeReview() { this.current.set(null); this.detail.set(null); }

  decide(approve: boolean) {
    const reason = this.form.controls.reason.value.trim();
    if (!approve && !reason) {
      this.form.controls.reason.setErrors({ server: 'Say why you are rejecting this request.' });
      this.form.controls.reason.markAsTouched();
      return;
    }
    this.busy.set(true); this.err.set('');
    this.api.decide(this.current()!.id, approve, reason || undefined).subscribe({
      next: () => {
        this.busy.set(false);
        this.toast.success(approve ? 'Approved. It will be assigned to an assignee.' : 'Rejected. The requester has been told why.');
        this.dashboardRefresh.notifyChanged();
        this.closeReview();
        this.load();
      },
      error: e => { this.busy.set(false); this.err.set(toApiError(e).message); }
    });
  }
}
