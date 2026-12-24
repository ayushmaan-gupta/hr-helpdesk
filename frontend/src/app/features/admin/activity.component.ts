import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminApi } from '../../core/api';
import { AuthService } from '../../core/auth.service';
import { canShowDemoRequests, DEMO_REQUEST_ERROR } from '../../core/config';
import { toApiError } from '../../core/http';
import { ActivityItem } from '../../core/models';
import { IconComponent } from '../../shared/icon.component';

const ICON: Record<string, string> = { status: 'clock', priority: 'flag', assignment: 'user' };

@Component({
  selector: 'app-activity',
  standalone: true,
  imports: [DatePipe, RouterLink, IconComponent],
  template: `
    <div class="page">
      <div class="page-head"><div><h1>Activity log</h1><p>Recent status, priority and assignment changes across all requests.</p></div>
        <button class="btn" type="button" (click)="load()"><app-icon name="refresh" [size]="16" />Refresh</button></div>
      <div class="card">
        @if (error()) { <div class="empty"><h3>We could not load requests</h3><p>{{ error() }}</p><button class="btn" (click)="load()">Try again</button></div> }
        @else if (!items()) { <div style="padding:20px" class="stack">@for (i of [1,2,3,4]; track i) { <div class="skeleton" style="height:36px"></div> }</div> }
        @else if (items()!.length === 0) { <div class="empty"><span class="empty-mark"><app-icon name="pulse" [size]="26" /></span><h3>No activity yet</h3><p>Changes will appear here as requests move.</p></div> }
        @else {
          <ul class="log" data-testid="activity-list">
            @for (a of items(); track $index) {
              <li><span class="ic {{ a.kind }}"><app-icon [name]="icon[a.kind]" [size]="15" /></span>
                <div class="txt"><a [routerLink]="['/requests', a.requestId]"><strong>{{ a.referenceNumber }}</strong></a> {{ a.summary }}<br><span class="muted small">{{ a.actorName }}</span></div>
                <span class="muted small nowrap">{{ a.at | date: 'd MMM, h:mm a' }}</span></li>
            }
          </ul>
        }
      </div>
    </div>`,
  styles: [`
    .log { list-style: none; margin: 0; padding: 8px 20px; } .log li { display: flex; gap: 14px; align-items: center; padding: 12px 0; border-bottom: 1px solid var(--line-2); } .log li:last-child { border: 0; } .txt { flex: 1; }
    .ic { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; background: var(--brand-soft); color: var(--brand-d); } .ic.priority { background: var(--coral-soft); color: var(--coral-text); } .ic.assignment { background: var(--blue-soft); color: var(--blue-text); }
  `]
})
export class ActivityComponent {
  private api = inject(AdminApi);
  private auth = inject(AuthService);
  items = signal<ActivityItem[] | null>(null);
  error = signal('');
  icon = ICON;
  constructor() { this.load(); }
  load() {
    this.error.set('');
    if (!canShowDemoRequests(this.auth.role())) {
      this.items.set(null);
      this.error.set(DEMO_REQUEST_ERROR);
      return;
    }

    this.api.activity(50).subscribe({ next: i => this.items.set(i), error: e => this.error.set(toApiError(e).message) });
  }
}
