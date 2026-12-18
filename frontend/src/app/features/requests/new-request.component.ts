import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AdminApi, RequestsApi } from '../../core/api';
import { ALLOWED_EXTENSIONS, MAX_FILE_BYTES } from '../../core/config';
import { applyServerErrors, toApiError } from '../../core/http';
import { FORM_ICON, formatBytes, LETTER_TYPES, PRIORITY_RANK, PRIORITIES, RECORD_FIELDS } from '../../core/labels';
import { Priority, SubCategory } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { PriorityBadgeComponent } from '../../shared/badges.component';
import { IconComponent } from '../../shared/icon.component';

const REFERENCE = /^[A-Za-z0-9][A-Za-z0-9\-_/]{3,39}$/;
const DETAIL_KEYS = ['letterType', 'purpose', 'addressedTo', 'field', 'oldValue', 'newValue', 'date', 'reference', 'acknowledged'] as const;

function notFuture(c: AbstractControl): ValidationErrors | null {
  if (!c.value) return null;
  const d = new Date(c.value + 'T00:00:00');
  return d.getTime() > Date.now() ? { future: true } : null;
}

export function addWorkingDays(start: Date, days: number): Date {
  const d = new Date(start);
  let left = days;
  while (left > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) left--; }
  return d;
}

@Component({
  selector: 'app-new-request',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, DatePipe, IconComponent, PriorityBadgeComponent],
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1>@if (selected()) { New {{ selected()!.name.toLowerCase() }} request } @else { What do you need from HR? }</h1>
          <p>@if (selected()) { Fill in the details below. You can follow progress from My requests. } @else { Pick the closest match so your request reaches the right person. }</p>
        </div>
        @if (selected()) { <button class="btn" type="button" (click)="back()" data-testid="change-type"><app-icon name="left" [size]="16" />Change type</button> }
      </div>

      @if (!selected()) {
        @if (loadError()) { <div class="banner error">{{ loadError() }}</div> }
        <div class="picker" data-testid="type-picker">
          @for (s of subs(); track s.id) {
            <button type="button" class="type card" (click)="choose(s)" [attr.data-testid]="'type-' + s.formType + '-' + s.id.slice(0, 4)">
              <span class="ico" [class.private]="s.isConfidential"><app-icon [name]="icon(s)" [size]="22" /></span>
              <h3>{{ s.name }}</h3>
              <p class="muted">{{ s.description }}</p>
              <div class="row">
                <span class="chip">{{ s.slaWorkingDays }} working days</span>
                @if (s.requiresApproval) { <span class="chip violet">Needs manager approval</span> }
                @if (s.isConfidential) { <span class="chip violet">Confidential</span> }
                @if (s.requiresAttachment) { <span class="chip">Document required</span> }
              </div>
            </button>
          } @empty {
            @for (i of [1,2,3,4,5,6]; track i) { <div class="card card-pad"><div class="skeleton" style="height:90px"></div></div> }
          }
        </div>
      } @else {
        <div class="layout">
          <form class="card card-pad stack" [formGroup]="form" (ngSubmit)="submit()" novalidate data-testid="request-form">
            @if (selected()!.isConfidential) {
              <div class="banner private" data-testid="confidential-notice">
                <app-icon name="lock" />
                <div><strong>This request is private.</strong> Only you, the HR agent assigned to it and an Admin can open it. Email alerts never include its details, and it is never sent to AI tools.</div>
              </div>
            }
            @if (formError()) { <div class="banner error" role="alert" data-testid="form-error"><app-icon name="alert" />{{ formError() }}</div> }

            <div class="form-grid">
              <div class="field full" [class.invalid]="bad('title')">
                <label for="title">Title</label>
                <input id="title" type="text" formControlName="title" maxlength="200" placeholder="A short summary" data-testid="field-title" />
                @if (bad('title')) { <span class="error">{{ msg('title', 'Give your request a title.') }}</span> }
              </div>

              @switch (selected()!.formType) {
                @case ('EmploymentLetter') {
                  <div class="field" [class.invalid]="bad('letterType')">
                    <label for="letterType">Letter type</label>
                    <select id="letterType" formControlName="letterType" data-testid="field-letterType">
                      <option value="">Choose a letter</option>
                      @for (l of letterTypes; track l) { <option [value]="l">{{ l }}</option> }
                    </select>
                    @if (bad('letterType')) { <span class="error">{{ msg('letterType', 'Choose the letter you need.') }}</span> }
                  </div>
                  <div class="field" [class.invalid]="bad('addressedTo')">
                    <label for="addressedTo">Addressed to</label>
                    <input id="addressedTo" type="text" formControlName="addressedTo" placeholder="For example, HDFC Bank" data-testid="field-addressedTo" />
                    @if (bad('addressedTo')) { <span class="error">{{ msg('addressedTo', 'Say who the letter is for.') }}</span> }
                  </div>
                  <div class="field full" [class.invalid]="bad('purpose')">
                    <label for="purpose">Purpose</label>
                    <input id="purpose" type="text" formControlName="purpose" placeholder="For example, home loan application" data-testid="field-purpose" />
                    @if (bad('purpose')) { <span class="error">{{ msg('purpose', 'Tell HR what the letter is for.') }}</span> }
                  </div>
                }
                @case ('RecordUpdate') {
                  <div class="field full" [class.invalid]="bad('field')">
                    <label for="field">What needs to change</label>
                    <select id="field" formControlName="field" data-testid="field-field">
                      <option value="">Choose a field</option>
                      @for (f of recordFields; track f) { <option [value]="f">{{ f }}</option> }
                    </select>
                    @if (bad('field')) { <span class="error">{{ msg('field', 'Choose the field to update.') }}</span> }
                  </div>
                  <div class="field" [class.invalid]="bad('oldValue')">
                    <label for="oldValue">Current value</label>
                    <input id="oldValue" type="text" formControlName="oldValue" data-testid="field-oldValue" />
                    @if (bad('oldValue')) { <span class="error">{{ msg('oldValue', 'Enter what HR has today.') }}</span> }
                  </div>
                  <div class="field" [class.invalid]="bad('newValue')">
                    <label for="newValue">New value</label>
                    <input id="newValue" type="text" formControlName="newValue" data-testid="field-newValue" />
                    @if (bad('newValue')) { <span class="error">{{ msg('newValue', 'Enter the corrected value.') }}</span> }
                  </div>
                }
                @case ('AttendanceCorrection') {
                  <div class="banner info full"><app-icon name="info" />Leave and attendance are tracked in the attendance system. Raise a request here only to correct a record or ask for an exception.</div>
                  <div class="field" [class.invalid]="bad('date')">
                    <label for="date">Date to correct</label>
                    <input id="date" type="date" formControlName="date" [max]="today" data-testid="field-date" />
                    @if (bad('date')) { <span class="error">{{ msg('date', 'Choose the date.') }}</span> }
                  </div>
                  <div class="field" [class.invalid]="bad('reference')">
                    <label for="reference">Reference ID in the attendance system</label>
                    <input id="reference" type="text" formControlName="reference" placeholder="For example, ATT-48213" data-testid="field-reference" />
                    @if (bad('reference')) { <span class="error">{{ msg('reference', 'Enter the reference ID.') }}</span> }
                  </div>
                }
              }

              <div class="field full" [class.invalid]="bad('description')">
                <label for="description">Description</label>
                <textarea id="description" formControlName="description" maxlength="5000" placeholder="Give HR the context they need" data-testid="field-description"></textarea>
                <span class="hint">{{ form.controls.description.value.length }} / 5000</span>
                @if (bad('description')) { <span class="error">{{ msg('description', 'Describe what you need.') }}</span> }
              </div>

              <div class="field">
                <label for="priority">Priority</label>
                <select id="priority" formControlName="priority" data-testid="field-priority">
                  @for (p of priorityOptions(); track p) { <option [value]="p">{{ p }}</option> }
                </select>
                <span class="hint">Set from the request type. You can raise it, not lower it.</span>
              </div>
            </div>

            <div class="field" [class.invalid]="!!fileError()">
              <span class="label">
                Supporting documents
                @if (needsFile()) { <span class="chip coral" style="margin-left:6px">Required</span> } @else { <span class="muted small">(optional)</span> }
              </span>
              <div class="drop" [class.over]="over()" (dragover)="$event.preventDefault(); over.set(true)" (dragleave)="over.set(false)" (drop)="drop($event)">
                <app-icon name="paperclip" [size]="20" />
                <span>Drag files here or <label class="pick" for="files">browse</label></span>
                <span class="hint">PDF, PNG, JPG or DOCX, up to 5 MB each, 5 files</span>
                <input id="files" type="file" multiple class="sr-only" accept=".pdf,.png,.jpg,.jpeg,.docx" (change)="pick($event)" data-testid="file-input" />
              </div>
              @if (fileError()) { <span class="error" data-testid="file-error">{{ fileError() }}</span> }
              @if (files().length) {
                <ul class="files">
                  @for (f of files(); track f.name + f.size; let i = $index) {
                    <li><app-icon name="file" [size]="16" /><span class="fn">{{ f.name }}</span><span class="muted small">{{ bytes(f.size) }}</span>
                      <button type="button" class="btn ghost sm" (click)="removeFile(i)" [attr.aria-label]="'Remove ' + f.name"><app-icon name="x" [size]="14" /></button></li>
                  }
                </ul>
              }
            </div>

            @if (selected()!.formType === 'Grievance') {
              <label class="check"><input type="checkbox" formControlName="acknowledged" data-testid="field-acknowledged" /><span>I understand this request is confidential and only a few people can see it.</span></label>
            }

            <div class="row">
              <button class="btn primary" type="submit" [disabled]="busy()" data-testid="submit-request">
                @if (busy()) { <span class="spinner"></span> }Submit request
              </button>
              <button class="btn ghost" type="button" routerLink="/my-requests">Cancel</button>
            </div>
          </form>

          <aside class="card card-pad stack next" data-testid="what-next">
            <h3>What happens next</h3>
            <ol>
              <li>Your request gets a reference number and is saved.</li>
              @if (selected()!.requiresApproval) { <li>The HR Manager reviews it and approves or declines it.</li> }
              <li>@if (selected()!.requiresApproval) { After approval, an } @else { An } available HR agent is assigned automatically.</li>
              <li>You get an email at each step and can reply here.</li>
            </ol>
            <div class="due">
              <span class="muted small">Expected by</span>
              <strong>{{ due() | date: 'EEEE, d MMM' }}</strong>
              <span class="muted small">{{ selected()!.slaWorkingDays }} working days, weekends not counted</span>
            </div>
            <div class="row"><span class="muted small">Starting priority</span><app-priority-badge [priority]="baseline()" /></div>
          </aside>
        </div>
      }
    </div>`,
  styles: [`
    .picker { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
    .type { text-align: left; padding: 20px; display: flex; flex-direction: column; gap: 8px; cursor: pointer; transition: border-color .15s, box-shadow .15s, transform .1s; font: inherit; }
    .type:hover { border-color: var(--brand); box-shadow: 0 8px 24px rgba(14,138,131,.14); transform: translateY(-2px); }
    .ico { width: 44px; height: 44px; border-radius: 12px; background: var(--brand-soft); color: var(--brand-d); display: grid; place-items: center; }
    .ico.private { background: var(--violet-soft); color: var(--violet); }
    .type p { flex: 1; font-size: .92rem; }
    .layout { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 20px; align-items: start; }
    .next { position: sticky; top: 84px; } .next ol { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 8px; color: var(--muted); }
    .due { background: var(--brand-soft); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; } .due strong { font-family: var(--font-head); font-size: 1.15rem; color: var(--ink); }
    .drop { border: 2px dashed var(--line); border-radius: 12px; padding: 22px; display: flex; flex-direction: column; align-items: center; gap: 4px; color: var(--muted); transition: background .15s, border-color .15s; text-align: center; }
    .drop.over { border-color: var(--brand); background: var(--brand-soft); } .pick { color: var(--brand-d); font-weight: 600; cursor: pointer; text-decoration: underline; }
    .files { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    .files li { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border: 1px solid var(--line); border-radius: 10px; } .fn { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    @media (max-width: 1000px) { .layout { grid-template-columns: 1fr; } .next { position: static; } }
  `]
})
export class NewRequestComponent {
  private fb = inject(FormBuilder);
  private api = inject(RequestsApi);
  private admin = inject(AdminApi);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);

  subs = signal<SubCategory[]>([]);
  selected = signal<SubCategory | null>(null);
  files = signal<File[]>([]);
  fileError = signal('');
  formError = signal('');
  loadError = signal('');
  busy = signal(false);
  over = signal(false);

  letterTypes = LETTER_TYPES;
  recordFields = RECORD_FIELDS;
  today = new Date().toISOString().slice(0, 10);
  bytes = formatBytes;

  form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(200)]],
    description: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(5000)]],
    priority: ['Medium'],
    letterType: [''], purpose: [''], addressedTo: [''],
    field: [''], oldValue: [''], newValue: [''],
    date: [''], reference: [''],
    acknowledged: [false]
  });

  baseline = computed<Priority>(() => {
    const s = this.selected();
    if (!s) return 'Medium';
    return (s.isConfidential || s.formType === 'Grievance') && PRIORITY_RANK[s.defaultPriority] > 2 ? 'High' : s.defaultPriority;
  });
  priorityOptions = computed(() => PRIORITIES.filter(p => PRIORITY_RANK[p] <= PRIORITY_RANK[this.baseline()]));
  needsFile = computed(() => !!this.selected() && (this.selected()!.requiresAttachment || this.selected()!.formType === 'RecordUpdate'));
  due = computed(() => addWorkingDays(new Date(), this.selected()?.slaWorkingDays ?? 0));

  constructor() {
    this.admin.subCategories().subscribe({
      next: s => {
        this.subs.set(s);
        const wanted = this.route.snapshot.queryParamMap.get('type');
        const pre = s.find(x => x.id === wanted);
        if (pre) this.choose(pre);
      },
      error: e => this.loadError.set(toApiError(e).message)
    });
  }

  icon(s: SubCategory) { return FORM_ICON[s.formType]; }

  choose(s: SubCategory) {
    this.selected.set(s);
    this.files.set([]);
    this.fileError.set('');
    this.formError.set('');
    this.form.reset({ priority: this.baseline(), acknowledged: false });
    const required: Record<string, string[]> = {
      EmploymentLetter: ['letterType', 'purpose', 'addressedTo'],
      RecordUpdate: ['field', 'oldValue', 'newValue'],
      AttendanceCorrection: ['date', 'reference']
    };
    for (const k of DETAIL_KEYS) {
      const c = this.form.get(k)!;
      c.clearValidators();
      if (required[s.formType]?.includes(k)) c.addValidators([Validators.required, Validators.maxLength(500)]);
      if (s.formType === 'AttendanceCorrection' && k === 'date') c.addValidators(notFuture);
      if (s.formType === 'AttendanceCorrection' && k === 'reference') c.addValidators(Validators.pattern(REFERENCE));
      if (s.formType === 'Grievance' && k === 'acknowledged') c.addValidators(Validators.requiredTrue);
      c.updateValueAndValidity({ emitEvent: false });
    }
  }

  back() { this.selected.set(null); }

  bad(name: string) { const c = this.form.get(name); return !!c && c.invalid && (c.touched || c.dirty); }

  msg(name: string, required: string): string {
    const e = this.form.get(name)?.errors ?? {};
    if (e['server']) return e['server'];
    if (e['required']) return required;
    if (e['minlength']) return `Add at least ${e['minlength'].requiredLength} characters.`;
    if (e['maxlength']) return `This can be up to ${e['maxlength'].requiredLength} characters.`;
    if (e['future']) return 'The date cannot be in the future.';
    if (e['pattern']) return 'Use the reference from the attendance system, for example ATT-48213.';
    return 'Check this field.';
  }

  pick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    this.add(Array.from(input.files ?? []));
    input.value = '';
  }
  drop(ev: DragEvent) { ev.preventDefault(); this.over.set(false); this.add(Array.from(ev.dataTransfer?.files ?? [])); }

  private add(incoming: File[]) {
    this.fileError.set('');
    const next = [...this.files()];
    for (const f of incoming) {
      const ext = '.' + (f.name.split('.').pop() ?? '').toLowerCase();
      if (!ALLOWED_EXTENSIONS.includes(ext)) { this.fileError.set(`${f.name} is not allowed. Use PDF, PNG, JPG or DOCX.`); continue; }
      if (f.size > MAX_FILE_BYTES) { this.fileError.set(`${f.name} is larger than 5 MB.`); continue; }
      if (f.size === 0) { this.fileError.set(`${f.name} is empty.`); continue; }
      if (next.length >= 5) { this.fileError.set('You can attach up to 5 files.'); break; }
      next.push(f);
    }
    this.files.set(next);
  }
  removeFile(i: number) { this.files.update(f => f.filter((_, idx) => idx !== i)); this.fileError.set(''); }

  submit() {
    this.formError.set('');
    const s = this.selected()!;
    this.form.markAllAsTouched();
    if (this.needsFile() && this.files().length === 0) this.fileError.set('Attach a supporting document to submit this request.');
    if (this.form.invalid || this.fileError() && this.needsFile() && this.files().length === 0) return;

    const v = this.form.getRawValue();
    const fd = new FormData();
    fd.append('subCategoryId', s.id);
    fd.append('title', v.title.trim());
    fd.append('description', v.description.trim());
    fd.append('priority', v.priority);
    const keys: Record<string, string[]> = {
      EmploymentLetter: ['letterType', 'purpose', 'addressedTo'],
      RecordUpdate: ['field', 'oldValue', 'newValue'],
      AttendanceCorrection: ['date', 'reference'],
      Grievance: ['acknowledged']
    };
    for (const k of keys[s.formType] ?? []) fd.append(`details[${k}]`, String(v[k as keyof typeof v]).trim());
    for (const f of this.files()) fd.append('files', f, f.name);

    this.busy.set(true);
    this.api.create(fd).subscribe({
      next: d => {
        this.toast.success(`Request ${d.summary.referenceNumber} submitted`);
        this.router.navigate(['/requests', d.summary.id]);
      },
      error: e => {
        this.busy.set(false);
        const err = toApiError(e);
        const left = applyServerErrors(this.form, err, { attachments: '__files' });
        const fileMsg = err.errors?.['attachments']?.[0];
        if (fileMsg) this.fileError.set(fileMsg);
        this.formError.set(left.filter(m => m !== fileMsg).join(' '));
      }
    });
  }
}
