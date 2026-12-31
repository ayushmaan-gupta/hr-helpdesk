import { DatePipe } from '@angular/common';
import { Component, ElementRef, ViewChild, computed, effect, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApi, RequestsApi } from '../../core/api';
import { AuthService } from '../../core/auth.service';
import { toApiError } from '../../core/http';
import { DETAIL_LABEL, formatBytes, PRIORITIES, PRIORITY_RANK, slaText, STATUS_ACTION, STATUS_LABEL, timeAgo } from '../../core/labels';
import { AiDraft, Priority, RequestDetail, RequestStatus, UserLookup } from '../../core/models';
import { ALLOWED_EXTENSIONS, canShowDemoRequests, DEMO_REQUEST_ERROR, MAX_FILE_BYTES } from '../../core/config';
import { ToastService } from '../../core/toast.service';
import { AvatarComponent } from '../../shared/avatar.component';
import { PriorityBadgeComponent, StatusBadgeComponent } from '../../shared/badges.component';
import { IconComponent } from '../../shared/icon.component';
import { ModalComponent } from '../../shared/modal.component';
import { AiEnhanceToolbarComponent, EnhanceRole, EnhanceTicketContext } from '../../shared/ai-enhance-toolbar.component';

type Tab = 'conversation' | 'files' | 'history';
type Dialog =
  | { kind: 'status'; status: RequestStatus }
  | { kind: 'reopen' } | { kind: 'priority' } | { kind: 'assign' }
  | { kind: 'approve' } | { kind: 'reject' };

interface Step { label: string; state: 'done' | 'current' | 'todo' | 'bad'; note?: string; }
interface TimelineItem { at: string; icon: string; title: string; detail?: string | null; tone: string; }

@Component({
  selector: 'app-request-detail',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, DatePipe, IconComponent, StatusBadgeComponent, PriorityBadgeComponent, AvatarComponent, ModalComponent, AiEnhanceToolbarComponent],
  template: `
    <div class="page">
      <a class="back" routerLink="/" (click)="$event.preventDefault(); goBack()" data-testid="back-link"><app-icon name="left" [size]="16" />Back to requests</a>

      @if (error()) {
        <div class="card empty" data-testid="detail-error">
          <span class="empty-mark" style="background:var(--coral-soft);color:var(--coral-text)"><app-icon name="alert" [size]="26" /></span>
          <h3>{{ notFound() ? 'Request not found' : 'We could not load requests' }}</h3>
          <p>{{ notFound() ? 'It may not exist, or you may not have access to it.' : error() }}</p>
          <a class="btn" routerLink="/">Go to your request list</a>
        </div>
      } @else if (!d()) {
        <div class="card card-pad stack"><div class="skeleton" style="height:28px;width:40%"></div><div class="skeleton" style="height:90px"></div><div class="skeleton" style="height:200px"></div></div>
      } @else {
        @let r = d()!;
        <header class="card card-pad head">
          <div class="stack" style="gap:10px">
            <div class="row"><span class="ref" data-testid="reference">{{ r.summary.referenceNumber }}</span>
              @if (r.summary.isConfidential) { <span class="chip violet"><app-icon name="lock" [size]="13" />Confidential</span> }
              <span class="chip">{{ r.summary.subCategoryName }}</span></div>
            <h1 data-testid="request-title">{{ r.summary.title }}</h1>
            <div class="row meta">
              <app-status-badge [status]="r.summary.status" />
              <app-priority-badge [priority]="r.summary.priority" />
              <span class="muted small">Raised by <strong>{{ r.summary.requesterName }}</strong> {{ ago(r.summary.createdAtUtc) }}</span>
            </div>
          </div>
        </header>

        <ol class="journey card card-pad" data-testid="journey" aria-label="Request progress">
          @for (s of steps(); track s.label) {
            <li [class]="s.state"><span class="node">@if (s.state === 'done') { <app-icon name="check" [size]="14" /> } @else if (s.state === 'bad') { <app-icon name="x" [size]="14" /> }</span>
              <span class="lbl">{{ s.label }}</span>@if (s.note) { <span class="note">{{ s.note }}</span> }</li>
          }
        </ol>

        @if (r.summary.status === 'Resolved' && outputs().length && r.summary.requesterId === auth.user()!.id) {
          <div class="banner ok done-card" data-testid="output-banner">
            <app-icon name="file" [size]="20" />
            <div style="flex:1"><strong>Your document is ready.</strong> {{ outputs()[0].fileName }}</div>
            <button class="btn sm primary" type="button" (click)="download(outputs()[0].id, outputs()[0].fileName)" data-testid="download-output"><app-icon name="download" [size]="16" />Download</button>
          </div>
        }
        @if (r.approval?.status === 'Rejected') {
          <div class="banner error" data-testid="rejected-banner"><app-icon name="x" />
            <div><strong>Not approved.</strong> {{ r.approval!.decisionComment }} <span class="muted">By {{ r.approval!.reviewedByName }}</span></div></div>
        }
        @if (actionError()) { <div class="banner error" role="alert" data-testid="action-error"><app-icon name="alert" />{{ actionError() }}</div> }

        <div class="grid">
          <div class="stack" style="min-width:0">
            <section class="card card-pad stack">
              <h2>Details</h2>
              <p class="desc" data-testid="description">{{ r.description }}</p>
              @if (detailRows().length) {
                <dl class="dl">
                  @for (row of detailRows(); track row[0]) { <div><dt>{{ row[0] }}</dt><dd>{{ row[1] }}</dd></div> }
                </dl>
              }
            </section>

            <section class="card">
              <div class="tabs" role="tablist">
                <button type="button" role="tab" [class.on]="tab() === 'conversation'" (click)="tab.set('conversation')" data-testid="tab-conversation">Conversation <span class="n">{{ r.comments.length }}</span></button>
                <button type="button" role="tab" [class.on]="tab() === 'files'" (click)="tab.set('files')" data-testid="tab-files">Files <span class="n">{{ r.attachments.length }}</span></button>
                <button type="button" role="tab" [class.on]="tab() === 'history'" (click)="tab.set('history')" data-testid="tab-history">History</button>
              </div>

              @switch (tab()) {
                @case ('conversation') {
                  <div class="chat" data-testid="comments">
                    @for (c of r.comments; track c.id) {
                      <article class="msg" [class.mine]="c.authorId === auth.user()!.id" [class.internal]="c.isInternal">
                        <app-avatar [name]="c.authorName" [size]="32" />
                        <div class="bubble">
                          <div class="who"><strong>{{ c.authorName }}</strong><span class="chip">{{ c.authorRole }}</span>
                            @if (c.isInternal) { <span class="chip coral"><app-icon name="lock" [size]="12" />Internal note</span> }
                            <span class="muted small">{{ c.createdAtUtc | date: 'd MMM, h:mm a' }}</span></div>
                          <p>{{ c.content }}</p>
                        </div>
                      </article>
                    } @empty { <p class="muted" style="padding:8px 4px">No messages yet. Questions and updates will show up here.</p> }
                  </div>
                  @if (r.permissions.canComment || r.permissions.canAddInternalNote) {
                    <form class="composer" [formGroup]="commentForm" (ngSubmit)="sendComment()" data-testid="comment-form">
                      <textarea #commentInput formControlName="content" rows="3" [placeholder]="commentForm.value.internal ? 'Write a note only HR can see' : 'Write a message'" aria-label="Message" data-testid="comment-input" (input)="onDraftInput($event)" (keydown)="onComposerKeydown($event)"></textarea>
                      @if (enhancedUndo() !== null) {
                        <button class="enhanced-undo" type="button" (click)="undoEnhancement()">Enhanced · Undo</button>
                      }
                      <div class="row">
                        @if (r.permissions.canAddInternalNote) {
                          <label class="check small"><input type="checkbox" formControlName="internal" data-testid="internal-toggle" />Internal note, hidden from the requester</label>
                        }
                        <span class="spacer"></span>
                        @if (auth.role() === 'Requester' || auth.role() === 'Assignee') {
                          <app-ai-enhance-toolbar [draft]="commentForm.controls.content.value" [role]="enhanceRole()"
                            [ticketContext]="enhanceContext()" (useEnhancedText)="useEnhancedDraft($event)" />
                        }
                        <button class="btn primary sm" type="submit" [disabled]="busy() || !commentForm.value.content?.trim()" data-testid="comment-send"><app-icon name="send" [size]="15" />Send</button>
                      </div>
                    </form>
                  } @else if (r.summary.status === 'Resolved') {
                    <p class="muted small" style="padding:0 20px 18px">This request is resolved. Reopen it to continue the conversation.</p>
                  }
                }
                @case ('files') {
                  <div class="files" data-testid="attachments">
                    @for (a of r.attachments; track a.id) {
                      <div class="file">
                        <span class="fi" [class.out]="a.isOutput"><app-icon name="file" [size]="18" /></span>
                        <div class="fm"><strong>{{ a.fileName }}</strong>
                          <span class="muted small">{{ bytes(a.sizeBytes) }} from {{ a.uploadedByName }}, {{ ago(a.createdAtUtc) }}</span></div>
                        @if (a.isOutput) { <span class="chip green">Finished document</span> }
                        <button class="btn sm" type="button" (click)="download(a.id, a.fileName)" [attr.data-testid]="'download-' + a.id"><app-icon name="download" [size]="15" />Download</button>
                      </div>
                    } @empty { <p class="muted" style="padding:8px 4px">No files attached.</p> }
                    <div class="row" style="padding-top:8px">
                      @if (r.permissions.canUploadSupporting) {
                        <label class="btn sm" for="up-support"><app-icon name="paperclip" [size]="15" />Add a file</label>
                        <input id="up-support" type="file" class="sr-only" accept=".pdf,.png,.jpg,.jpeg,.docx" (change)="upload($event, false)" data-testid="upload-support" />
                      }
                      @if (r.permissions.canUploadOutput) {
                        <label class="btn sm primary" for="up-out"><app-icon name="file" [size]="15" />Upload finished document</label>
                        <input id="up-out" type="file" class="sr-only" accept=".pdf,.png,.jpg,.jpeg,.docx" (change)="upload($event, true)" data-testid="upload-output" />
                      }
                    </div>
                  </div>
                }
                @case ('history') {
                  <ul class="timeline" data-testid="history">
                    @for (t of timeline(); track $index) {
                      <li><span class="tl-dot {{ t.tone }}"><app-icon [name]="t.icon" [size]="13" /></span>
                        <div><strong>{{ t.title }}</strong>@if (t.detail) { <p class="muted small">{{ t.detail }}</p> }
                          <span class="muted small">{{ t.at | date: 'd MMM y, h:mm a' }}</span></div></li>
                    }
                  </ul>
                }
              }
            </section>
          </div>

          <aside class="stack side">
            <section class="card card-pad stack" data-testid="actions-card">
              <h3>Actions</h3>
              @for (s of r.permissions.nextStatuses; track s) {
                <button class="btn" [class.primary]="s === 'InProgress' || s === 'Resolved'" type="button" (click)="startStatus(s)" [attr.data-testid]="'action-' + s">{{ actionLabel(s) }}</button>
              }
              @if (r.permissions.canDecideApproval) {
                <button class="btn primary" type="button" (click)="open({ kind: 'approve' })" data-testid="approve-button"><app-icon name="check" [size]="16" />Approve</button>
                <button class="btn danger" type="button" (click)="open({ kind: 'reject' })" data-testid="reject-button"><app-icon name="x" [size]="16" />Reject</button>
              }
              @if (r.permissions.canReopen) { <button class="btn" type="button" (click)="open({ kind: 'reopen' })" data-testid="reopen-button"><app-icon name="refresh" [size]="16" />Reopen request</button> }
              @if (r.permissions.canChangePriority) { <button class="btn" type="button" (click)="open({ kind: 'priority' })" data-testid="priority-button"><app-icon name="flag" [size]="16" />Change priority</button> }
              @if (r.permissions.canAssign) { <button class="btn" type="button" (click)="openAssign()" data-testid="assign-button"><app-icon name="userplus" [size]="16" />{{ r.summary.assigneeName ? 'Reassign' : 'Assign' }}</button> }
              @if (noActions()) { <p class="muted small">Nothing for you to do right now.</p> }
            </section>

            <section class="card card-pad stack">
              <h3>People</h3>
              <div class="person"><app-avatar [name]="r.summary.requesterName" /><div><span class="muted small">Requester</span><strong>{{ r.summary.requesterName }}</strong></div></div>
              <div class="person">
                @if (r.summary.assigneeName) { <app-avatar [name]="r.summary.assigneeName" /> } @else { <span class="ph"></span> }
                <div><span class="muted small">Assigned to</span><strong data-testid="assignee-name">{{ r.summary.assigneeName ?? 'Not assigned yet' }}</strong></div></div>
            </section>

            <section class="card card-pad stack" data-testid="sla-card">
              <h3>Deadline</h3>
              <div class="sla" [class.late]="r.summary.isOverdue">
                <strong>{{ sla() }}</strong>
                @if (r.summary.dueAtUtc) { <span class="muted small">Due {{ r.summary.dueAtUtc | date: 'EEE d MMM y' }}</span> }
              </div>
              <div class="meter"><span [style.width.%]="elapsed()" [class.late]="r.summary.isOverdue"></span></div>
              <span class="muted small">Counted in working days. Weekends are skipped.</span>
            </section>

            @if (r.permissions.canGenerateAiDraft) {
              <section class="card card-pad stack ai" data-testid="ai-card">
                <div class="row"><app-icon name="sparkles" /><h3>Letter draft</h3></div>
                <p class="muted small">Creates draft text from the letter type, purpose and addressee. It only suggests. Review it before you issue the letter.</p>
                <button class="btn" type="button" (click)="draft()" [disabled]="drafting()" data-testid="ai-generate">
                  @if (drafting()) { <span class="spinner"></span>Drafting } @else { <app-icon name="sparkles" [size]="16" />Generate draft }
                </button>
                @if (ai(); as a) {
                  <div class="chip" [class.teal]="a.source === 'ai'" style="align-self:flex-start" data-testid="ai-source">{{ a.source === 'ai' ? 'Drafted with AI' : 'Template draft' }}</div>
                  @if (a.message) { <p class="muted small">{{ a.message }}</p> }
                  <textarea [value]="a.text" (input)="editDraft($event)" rows="12" aria-label="Letter draft" data-testid="ai-text"></textarea>
                  <button class="btn sm" type="button" (click)="copy()" data-testid="ai-copy">Copy text</button>
                }
              </section>
            }
          </aside>
        </div>

        @if (dialog(); as dlg) {
          <app-modal [title]="dialogTitle(dlg)" (closed)="close()">
            <form [formGroup]="dform" (ngSubmit)="confirm()" id="dialog-form" class="stack" novalidate>
              @if (dialogError()) { <div class="banner error" role="alert">{{ dialogError() }}</div> }
              @switch (dlg.kind) {
                @case ('priority') {
                  <div class="field"><label for="d-priority">New priority</label>
                    <select id="d-priority" formControlName="priority" data-testid="dialog-priority">
                      @for (p of priorityChoices(); track p) { <option [value]="p">{{ p }}</option> }
                    </select>
                    @if (r.summary.isConfidential) { <span class="hint">Confidential requests stay at High or above.</span> }</div>
                }
                @case ('assign') {
                  <div class="field"><label for="d-assignee">Assign to</label>
                    <select id="d-assignee" formControlName="assigneeId" data-testid="dialog-assignee">
                      <option value="">Choose a person</option>
                      @for (a of assignees(); track a.id) { <option [value]="a.id">{{ a.fullName }}</option> }
                    </select></div>
                  @if (forceNeeded()) { <label class="check"><input type="checkbox" formControlName="force" data-testid="dialog-force" /><span>Assign anyway, even though this person is not mapped to this request type.</span></label> }
                }
              }
              <div class="field" [class.invalid]="dform.controls.reason.invalid && dform.controls.reason.touched">
                <label for="d-reason">{{ reasonLabel(dlg) }}</label>
                <textarea id="d-reason" formControlName="reason" rows="3" data-testid="dialog-reason"></textarea>
                @if (dform.controls.reason.invalid && dform.controls.reason.touched) { <span class="error">{{ dform.controls.reason.errors?.['server'] ?? 'This is required.' }}</span> }
              </div>
            </form>
            <ng-container footer>
              <button class="btn" type="button" (click)="close()">Cancel</button>
              <button class="btn" [class.danger]="dlg.kind === 'reject'" [class.primary]="dlg.kind !== 'reject'" type="submit" form="dialog-form" [disabled]="busy()" data-testid="dialog-confirm">
                @if (busy()) { <span class="spinner"></span> }{{ confirmLabel(dlg) }}
              </button>
            </ng-container>
          </app-modal>
        }
      }
    </div>`,
  styles: [`
    .back { display: inline-flex; align-items: center; gap: 4px; color: var(--muted); font-weight: 500; width: fit-content; }
    .ref { font-family: var(--font-head); font-weight: 700; color: var(--brand-d); letter-spacing: .02em; }
    .head h1 { font-size: 1.6rem; max-width: 40ch; }
    .grid { display: grid; grid-template-columns: minmax(0, 1fr) 330px; gap: 20px; align-items: start; }
    .side { position: sticky; top: 84px; }
    .desc { white-space: pre-wrap; line-height: 1.6; max-width: 72ch; }
    .dl { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 14px; margin: 0; padding-top: 14px; border-top: 1px solid var(--line-2); }
    .dl dt { font-size: .8rem; color: var(--muted); } .dl dd { margin: 2px 0 0; font-weight: 600; color: var(--ink); }
    .journey { list-style: none; margin: 0; display: flex; padding: 22px 28px; overflow-x: auto; gap: 0; }
    .journey li { flex: 1; min-width: 120px; position: relative; display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; }
    .journey li:not(:last-child)::after { content: ''; position: absolute; top: 13px; left: calc(50% + 18px); right: calc(-50% + 18px); height: 3px; background: var(--line); border-radius: 2px; }
    .journey li.done:not(:last-child)::after { background: var(--brand); }
    .node { width: 28px; height: 28px; border-radius: 50%; border: 3px solid var(--line); background: var(--surface-2); display: grid; place-items: center; color: var(--brand-on); z-index: 1; }
    .done .node { background: var(--brand); border-color: var(--brand); } .current .node { border-color: var(--brand); box-shadow: 0 0 0 5px color-mix(in srgb, var(--brand) 22%, transparent); }
    .bad .node { background: var(--coral); border-color: var(--coral); } .lbl { font-weight: 600; font-size: .88rem; color: var(--ink); } .todo .lbl { color: var(--faint); } .note { font-size: .78rem; color: var(--muted); }
    .done-card { align-items: center; }
    .tabs { display: flex; gap: 4px; padding: 6px 12px 0; border-bottom: 1px solid var(--line-2); }
    .tabs button { background: none; border: 0; padding: 12px 14px; font-weight: 600; color: var(--muted); border-bottom: 2px solid transparent; }
    .tabs button.on { color: var(--brand-d); border-bottom-color: var(--brand); } .n { background: var(--slate-soft); border-radius: 999px; padding: 0 7px; font-size: .75rem; margin-left: 4px; }
    .chat { padding: 18px 20px; display: flex; flex-direction: column; gap: 16px; }
    .msg { display: flex; gap: 12px; align-items: flex-start; } .bubble { background: var(--bg); border-radius: 4px 14px 14px 14px; padding: 10px 14px; max-width: 640px; min-width: 0; }
    .mine .bubble { background: var(--brand-soft); } .internal .bubble { background: var(--amber-soft); border: 1px dashed var(--amber-border); }
    .who { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-bottom: 4px; } .bubble p { white-space: pre-wrap; overflow-wrap: anywhere; }
    .composer { position: relative; padding: 0 20px 20px; display: flex; flex-direction: column; gap: 10px; }
    .enhanced-undo { align-self: flex-start; padding: 0; border: 0; background: transparent; color: var(--brand-d); font-size: .78rem; font-weight: 600; }
    .enhanced-undo:hover { text-decoration: underline; }
    .files { padding: 14px 20px 20px; display: flex; flex-direction: column; gap: 10px; }
    .file { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; flex-wrap: wrap; }
    .fi { width: 36px; height: 36px; border-radius: 10px; background: var(--slate-soft); display: grid; place-items: center; color: var(--muted); } .fi.out { background: var(--green-soft); color: var(--green-text); }
    .fm { flex: 1; display: flex; flex-direction: column; min-width: 160px; overflow-wrap: anywhere; }
    .timeline { list-style: none; margin: 0; padding: 18px 22px; display: flex; flex-direction: column; gap: 18px; position: relative; }
    .timeline li { display: flex; gap: 14px; position: relative; } .timeline li:not(:last-child)::before { content: ''; position: absolute; left: 11px; top: 26px; bottom: -18px; width: 2px; background: var(--line-2); }
    .tl-dot { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; flex: none; background: var(--slate-soft); color: var(--muted); }
    .tl-dot.teal { background: var(--brand-soft); color: var(--brand-d); } .tl-dot.green { background: var(--green-soft); color: var(--green-text); } .tl-dot.coral { background: var(--coral-soft); color: var(--coral-text); } .tl-dot.violet { background: var(--violet-soft); color: var(--violet-text); } .tl-dot.amber { background: var(--amber-soft); color: var(--amber-text); }
    .person { display: flex; gap: 12px; align-items: center; } .person div { display: flex; flex-direction: column; line-height: 1.3; } .ph { width: 30px; height: 30px; border-radius: 50%; border: 2px dashed var(--line); }
    .sla strong { font-family: var(--font-head); font-size: 1.25rem; color: var(--ink); display: block; } .sla.late strong { color: var(--coral-text); }
    .meter { height: 8px; border-radius: 6px; background: var(--slate-soft); overflow: hidden; } .meter span { display: block; height: 100%; background: var(--brand); border-radius: 6px; } .meter span.late { background: var(--coral); }
    .ai { border-color: var(--line); background: var(--ai-surface); }
    .ai textarea { font-size: .88rem; }
    @media (max-width: 1000px) { .grid { grid-template-columns: 1fr; } .side { position: static; } }
  `]
})
export class RequestDetailComponent {
  id = input.required<string>();

  auth = inject(AuthService);
  private api = inject(RequestsApi);
  private admin = inject(AdminApi);
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);

  d = signal<RequestDetail | null>(null);
  error = signal('');
  notFound = signal(false);
  actionError = signal('');
  busy = signal(false);
  tab = signal<Tab>('conversation');
  dialog = signal<Dialog | null>(null);
  dialogError = signal('');
  assignees = signal<UserLookup[]>([]);
  forceNeeded = signal(false);
  ai = signal<AiDraft | null>(null);
  drafting = signal(false);
  enhancedUndo = signal<string | null>(null);
  private enhancedText = '';
  @ViewChild('commentInput') commentInput?: ElementRef<HTMLTextAreaElement>;

  bytes = formatBytes;
  ago = timeAgo;

  commentForm = this.fb.nonNullable.group({ content: '', internal: false });
  dform = this.fb.nonNullable.group({ reason: '', priority: 'High', assigneeId: '', force: false });

  outputs = computed(() => this.d()?.attachments.filter(a => a.isOutput) ?? []);
  sla = computed(() => (this.d() ? slaText(this.d()!.summary) : ''));
  noActions = computed(() => {
    const p = this.d()?.permissions;
    return !!p && !p.nextStatuses.length && !p.canDecideApproval && !p.canReopen && !p.canChangePriority && !p.canAssign;
  });

  elapsed = computed(() => {
    const s = this.d()?.summary;
    if (!s?.dueAtUtc) return 0;
    if (s.status === 'Resolved') return 100;
    const start = new Date(s.createdAtUtc).getTime(), end = new Date(s.dueAtUtc).getTime();
    return Math.max(4, Math.min(100, ((Date.now() - start) / Math.max(1, end - start)) * 100));
  });

  detailRows = computed(() => {
    const det = this.d()?.details ?? {};
    return Object.entries(det).filter(([k, v]) => k !== 'acknowledged' && v).map(([k, v]) => [DETAIL_LABEL[k] ?? k, v] as [string, string]);
  });

  priorityChoices = computed<Priority[]>(() => {
    const s = this.d()?.summary;
    const floor = s?.isConfidential ? 2 : 4;
    return PRIORITIES.filter(p => PRIORITY_RANK[p] <= floor && p !== s?.priority);
  });

  steps = computed<Step[]>(() => {
    const r = this.d();
    if (!r) return [];
    const st = r.summary.status;
    const rejected = r.approval?.status === 'Rejected';
    const out: Step[] = [{ label: 'Submitted', state: 'done' }];

    if (r.requiresApproval) {
      out.push({
        label: 'Manager approval',
        state: rejected ? 'bad' : st === 'WaitingForApproval' ? 'current' : 'done',
        note: rejected ? 'Not approved' : st === 'WaitingForApproval' ? 'Waiting for decision' : undefined
      });
    }
    const worked = ['InProgress', 'Blocked', 'Reopened', 'Resolved'].includes(st) && !rejected;
    const pre = st === 'New' || st === 'WaitingForApproval';
    out.push({
      label: 'In progress',
      state: rejected ? 'todo' : st === 'Resolved' ? 'done' : worked ? 'current' : 'todo',
      note: st === 'Blocked' ? 'Blocked, waiting on you or HR' : st === 'Reopened' ? 'Reopened' : pre && !rejected ? (r.summary.assigneeName ? 'Assigned' : 'Waiting for an assignee') : undefined
    });
    out.push({ label: rejected ? 'Closed' : 'Resolved', state: st === 'Resolved' ? (rejected ? 'bad' : 'done') : 'todo' });
    return out;
  });

  timeline = computed<TimelineItem[]>(() => {
    const r = this.d();
    if (!r) return [];
    const items: TimelineItem[] = [];
    for (const h of r.statusHistory) {
      if (h.previousStatus === 'New' && h.newStatus === 'New') items.push({ at: h.createdAtUtc, icon: 'plus', tone: 'teal', title: `Request created by ${h.changedByName}` });
      else items.push({
        at: h.createdAtUtc, icon: h.newStatus === 'Resolved' ? 'check' : h.newStatus === 'Blocked' ? 'alert' : h.newStatus === 'Reopened' ? 'refresh' : 'clock',
        tone: h.newStatus === 'Resolved' ? 'green' : h.newStatus === 'Blocked' ? 'amber' : h.newStatus === 'Reopened' ? 'coral' : h.newStatus === 'WaitingForApproval' ? 'violet' : 'teal',
        title: `${STATUS_LABEL[h.previousStatus]} to ${STATUS_LABEL[h.newStatus]} by ${h.changedByName}`, detail: h.reason
      });
    }
    for (const h of r.priorityHistory) items.push({ at: h.createdAtUtc, icon: 'flag', tone: 'coral', title: `Priority ${h.previousPriority} to ${h.newPriority} by ${h.changedByName}`, detail: h.reason });
    for (const h of r.assignmentHistory) items.push({
      at: h.createdAtUtc, icon: 'user', tone: 'teal',
      title: h.previousAssigneeName ? `Reassigned from ${h.previousAssigneeName} to ${h.newAssigneeName}` : `Assigned to ${h.newAssigneeName}`,
      detail: `${h.isAutomatic ? 'Automatic, by workload' : 'By ' + h.assignedByName}${h.reason && !h.isAutomatic ? '. ' + h.reason : ''}`
    });
    return items.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  });

  constructor() {
    effect(() => { this.load(this.id()); });
  }

  load(id: string) {
    this.error.set(''); this.notFound.set(false); this.d.set(null); this.ai.set(null);
    if (!canShowDemoRequests(this.auth.role())) {
      this.error.set(DEMO_REQUEST_ERROR);
      return;
    }

    this.api.get(id).subscribe({
      next: r => this.d.set(r),
      error: e => { const x = toApiError(e); this.notFound.set(x.status === 404); this.error.set(x.message); }
    });
  }

  goBack() { history.length > 1 ? history.back() : (location.href = '/'); }

  actionLabel(s: RequestStatus): string {
    if (s === 'InProgress') return this.d()!.summary.status === 'Blocked' ? 'Resume work' : 'Start work';
    return STATUS_ACTION[s] ?? STATUS_LABEL[s];
  }

  // ----- comments & files

  sendComment() {
    const { content, internal } = this.commentForm.getRawValue();
    if (!content.trim()) return;
    this.enhancedUndo.set(null);
    this.busy.set(true); this.actionError.set('');
    this.api.comment(this.id(), content.trim(), internal).subscribe({
      next: () => { this.commentForm.reset({ content: '', internal: false }); this.refresh(); },
      error: e => { this.busy.set(false); this.actionError.set(toApiError(e).message); }
    });
  }

  enhanceRole(): EnhanceRole {
    return this.auth.role() === 'Assignee' ? 'assignee' : 'employee';
  }

  enhanceContext(): EnhanceTicketContext {
    const request = this.d();
    const lastMessage = request?.comments.filter(comment => !comment.isInternal).at(-1)?.content;
    return {
      referenceId: request?.summary.referenceNumber ?? '',
      title: request?.summary.title ?? '',
      status: request ? STATUS_LABEL[request.summary.status] : '',
      ...(lastMessage ? { lastMessage } : {})
    };
  }

  useEnhancedDraft(text: string) {
    this.enhancedUndo.set(this.commentForm.controls.content.value);
    this.enhancedText = text;
    this.commentForm.controls.content.setValue(text);
    queueMicrotask(() => this.commentInput?.nativeElement.focus());
  }

  undoEnhancement() {
    const original = this.enhancedUndo();
    if (original === null) return;
    this.commentForm.controls.content.setValue(original);
    this.enhancedUndo.set(null);
    queueMicrotask(() => this.commentInput?.nativeElement.focus());
  }

  onDraftInput(event: Event) {
    const textarea = event.target as HTMLTextAreaElement;
    if (this.enhancedUndo() !== null && textarea.value !== this.enhancedText) this.enhancedUndo.set(null);
  }

  onComposerKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      this.sendComment();
    }
  }

  upload(ev: Event, isOutput: boolean) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const ext = '.' + (file.name.split('.').pop() ?? '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) { this.actionError.set(`${file.name} is not allowed. Use PDF, PNG, JPG or DOCX.`); return; }
    if (file.size > MAX_FILE_BYTES) { this.actionError.set(`${file.name} is larger than 5 MB.`); return; }
    this.actionError.set('');
    this.api.upload(this.id(), file, isOutput).subscribe({
      next: () => { this.toast.success(isOutput ? 'Finished document uploaded' : 'File added'); this.refresh(); },
      error: e => this.actionError.set(toApiError(e).errors?.['attachments']?.[0] ?? toApiError(e).message)
    });
  }

  download(attId: string, name: string) {
    this.api.download(this.id(), attId).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = name; a.click();
        URL.revokeObjectURL(url);
      },
      error: e => this.toast.error(toApiError(e).message)
    });
  }

  private refresh() {
    this.api.get(this.id()).subscribe({
      next: r => { this.d.set(r); this.busy.set(false); },
      error: () => this.busy.set(false)
    });
  }

  // ----- AI

  draft() {
    this.drafting.set(true); this.actionError.set('');
    this.api.aiDraft(this.id()).subscribe({
      next: a => { this.ai.set(a); this.drafting.set(false); },
      error: e => { this.drafting.set(false); this.actionError.set(toApiError(e).message); }
    });
  }
  editDraft(ev: Event) { const a = this.ai(); if (a) this.ai.set({ ...a, text: (ev.target as HTMLTextAreaElement).value }); }
  copy() { navigator.clipboard?.writeText(this.ai()?.text ?? '').then(() => this.toast.success('Draft copied'), () => this.toast.error('Could not copy. Select the text and copy it manually.')); }

  // ----- dialogs

  startStatus(s: RequestStatus) {
    if (s === 'Blocked' || s === 'Resolved' || s === 'WaitingForApproval') this.open({ kind: 'status', status: s });
    else this.runStatus(s);
  }

  private runStatus(s: RequestStatus, reason?: string) {
    this.busy.set(true); this.actionError.set('');
    this.api.changeStatus(this.id(), s, reason).subscribe({
      next: r => { this.d.set(r); this.busy.set(false); this.close(); this.toast.success(`Status is now ${STATUS_LABEL[s].toLowerCase()}`); },
      error: e => this.fail(e)
    });
  }

  open(dlg: Dialog) {
    this.dialogError.set(''); this.forceNeeded.set(false);
    this.dform.reset({ reason: '', priority: this.priorityChoices()[0] ?? 'High', assigneeId: '', force: false });
    const reason = this.dform.controls.reason;
    const needs = dlg.kind === 'reopen' || dlg.kind === 'priority' || dlg.kind === 'reject' || (dlg.kind === 'status' && dlg.status === 'Blocked');
    reason.setValidators(needs ? [Validators.required, Validators.minLength(3)] : []);
    reason.updateValueAndValidity();
    this.dialog.set(dlg);
  }

  openAssign() {
    this.open({ kind: 'assign' });
    if (!this.assignees().length) this.admin.assignees().subscribe({ next: a => this.assignees.set(a) });
  }

  close() { this.dialog.set(null); this.busy.set(false); }

  confirm() {
    const dlg = this.dialog();
    if (!dlg) return;
    this.dform.markAllAsTouched();
    if (this.dform.invalid) return;
    const v = this.dform.getRawValue();
    const reason = v.reason.trim() || undefined;
    this.busy.set(true); this.dialogError.set('');
    const done = (msg: string) => (r: RequestDetail) => { this.d.set(r); this.close(); this.toast.success(msg); };
    const fail = (e: unknown) => {
      this.busy.set(false);
      const err = toApiError(e);
      if (err.status === 409 && err.message.includes('Confirm to assign anyway')) this.forceNeeded.set(true);
      this.dialogError.set(err.errors ? Object.values(err.errors).flat().join(' ') : err.message);
    };

    switch (dlg.kind) {
      case 'status': this.api.changeStatus(this.id(), dlg.status, reason).subscribe({ next: done(`Status is now ${STATUS_LABEL[dlg.status].toLowerCase()}`), error: fail }); break;
      case 'reopen': this.api.reopen(this.id(), reason!).subscribe({ next: done('Request reopened'), error: fail }); break;
      case 'priority': this.api.changePriority(this.id(), v.priority as Priority, reason!).subscribe({ next: done('Priority updated'), error: fail }); break;
      case 'assign':
        if (!v.assigneeId) { this.busy.set(false); this.dialogError.set('Choose a person to assign.'); return; }
        this.api.assign(this.id(), v.assigneeId, reason, v.force).subscribe({ next: done('Assignee updated'), error: fail }); break;
      case 'approve': this.api.decide(this.id(), true, reason).subscribe({ next: done('Request approved'), error: fail }); break;
      case 'reject': this.api.decide(this.id(), false, reason).subscribe({ next: done('Request rejected'), error: fail }); break;
    }
  }

  private fail(e: unknown) { this.busy.set(false); this.actionError.set(toApiError(e).message); }

  dialogTitle(d: Dialog): string {
    switch (d.kind) {
      case 'status': return d.status === 'Blocked' ? 'Mark as blocked' : d.status === 'Resolved' ? 'Resolve this request' : 'Ask for manager approval';
      case 'reopen': return 'Reopen this request';
      case 'priority': return 'Change priority';
      case 'assign': return this.d()?.summary.assigneeName ? 'Reassign request' : 'Assign request';
      case 'approve': return 'Approve this request';
      default: return 'Reject this request';
    }
  }
  reasonLabel(d: Dialog): string {
    switch (d.kind) {
      case 'status': return d.status === 'Blocked' ? 'What is blocking it? The requester will see this.' : 'Note (optional)';
      case 'reopen': return 'What still needs to be fixed?';
      case 'priority': return 'Why is the priority changing?';
      case 'reject': return 'Reason for rejecting (the requester will see this)';
      case 'assign': return 'Note (optional)';
      default: return 'Comment (optional)';
    }
  }
  confirmLabel(d: Dialog): string {
    switch (d.kind) {
      case 'status': return d.status === 'Blocked' ? 'Mark as blocked' : d.status === 'Resolved' ? 'Resolve request' : 'Send for approval';
      case 'reopen': return 'Reopen request';
      case 'priority': return 'Update priority';
      case 'assign': return 'Assign';
      case 'approve': return 'Approve';
      default: return 'Reject request';
    }
  }
}
