import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { debounceTime } from 'rxjs';
import { AdminApi } from '../../core/api';
import { applyServerErrors, toApiError } from '../../core/http';
import { ManagedUser, Paged, Role, SubCategory } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { ModalComponent } from '../../shared/modal.component';
import { PagerComponent } from '../../shared/pager.component';

const ROLES: Role[] = ['Requester', 'Assignee', 'HR Manager', 'Admin'];

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [ReactiveFormsModule, IconComponent, AvatarComponent, ModalComponent, PagerComponent],
  template: `
    <div class="page">
      <div class="page-head"><div><h1>Users</h1><p>Create accounts, set roles and reporting managers, and choose which request types each HR agent handles.</p></div>
        <button class="btn primary" type="button" (click)="edit(null)" data-testid="add-user"><app-icon name="userplus" />Add user</button></div>

      <div class="card">
        <form class="filters" [formGroup]="filter">
          <div class="field grow"><label for="u-s" class="sr-only">Search</label><input id="u-s" type="search" formControlName="search" placeholder="Search by name or email" data-testid="user-search" /></div>
          <div class="field"><label for="u-r" class="sr-only">Role</label><select id="u-r" formControlName="role" data-testid="user-role-filter"><option value="">All roles</option>@for (r of roles; track r) { <option [value]="r">{{ r }}</option> }</select></div>
        </form>
        @if (error()) { <div class="empty"><h3>We could not load users</h3><p>{{ error() }}</p><button class="btn" (click)="load()">Try again</button></div> }
        @else if (!data()) { <div style="padding:16px" class="stack">@for (i of [1,2,3,4]; track i) { <div class="skeleton" style="height:40px"></div> }</div> }
        @else if (data()!.items.length === 0) { <div class="empty"><h3>No users match</h3><p>Try a different search.</p></div> }
        @else {
          <div class="table-wrap">
            <table class="table" data-testid="user-table">
              <thead><tr><th>Name</th><th>Role</th><th>Reports to</th><th>Status</th><th></th></tr></thead>
              <tbody>
                @for (u of data()!.items; track u.id) {
                  <tr [attr.data-testid]="'user-' + u.email">
                    <td><span class="row" style="gap:10px;flex-wrap:nowrap"><app-avatar [name]="u.fullName" [size]="32" /><span><div class="cell-title">{{ u.fullName }}</div><div class="cell-sub">{{ u.email }}</div></span></span></td>
                    <td>{{ u.role }}@if (u.role === 'Assignee') { <div class="cell-sub">{{ u.subCategoryIds.length }} request types</div> }</td>
                    <td class="muted">{{ u.reportingManagerName ?? 'None' }}</td>
                    <td>@if (!u.isActive) { <span class="chip">Inactive</span> } @else if (u.isLockedOut) { <span class="chip coral"><app-icon name="lock" [size]="12" />Locked</span> } @else { <span class="chip green">Active</span> }
                      @if (u.role === 'Assignee' && u.isActive && !u.isAvailable) { <span class="chip" style="margin-left:4px">Unavailable</span> }</td>
                    <td class="actions">
                      @if (u.isLockedOut) { <button class="btn sm" type="button" (click)="unlock(u)" [attr.data-testid]="'unlock-' + u.email"><app-icon name="unlock" [size]="14" />Unlock</button> }
                      @if (u.role === 'Assignee') { <button class="btn sm" type="button" (click)="mapping(u)" [attr.data-testid]="'map-' + u.email">Request types</button> }
                      <button class="btn sm" type="button" (click)="edit(u)" [attr.data-testid]="'edit-' + u.email"><app-icon name="edit" [size]="14" />Edit</button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <app-pager [page]="data()!.page" [pageSize]="data()!.pageSize" [total]="data()!.total" (pageChange)="go($event)" />
        }
      </div>

      @if (editing() !== undefined) {
        <app-modal [title]="editing() ? 'Edit user' : 'Add user'" [width]="620" (closed)="editing.set(undefined)">
          <form id="user-form" [formGroup]="form" (ngSubmit)="save()" class="form-grid" novalidate>
            @if (formError()) { <div class="banner error full">{{ formError() }}</div> }
            <div class="field full" [class.invalid]="bad('fullName')"><label for="fn">Full name</label><input id="fn" type="text" formControlName="fullName" data-testid="user-name" />@if (bad('fullName')) { <span class="error">{{ err('fullName', 'Enter a name.') }}</span> }</div>
            <div class="field full" [class.invalid]="bad('email')"><label for="em">Email</label><input id="em" type="email" formControlName="email" [readOnly]="!!editing()" data-testid="user-email" />@if (bad('email')) { <span class="error">{{ err('email', 'Enter a valid email address.') }}</span> }</div>
            <div class="field full" [class.invalid]="bad('password')"><label for="pw">{{ editing() ? 'New password (leave empty to keep)' : 'Temporary password' }}</label><input id="pw" type="password" formControlName="password" autocomplete="new-password" data-testid="user-password" />
              @if (bad('password')) { <span class="error">{{ err('password', 'Use 8+ characters with upper, lower, digit and symbol.') }}</span> }</div>
            <div class="field"><label for="ro">Role</label><select id="ro" formControlName="role" data-testid="user-role">@for (r of roles; track r) { <option [value]="r">{{ r }}</option> }</select></div>
            <div class="field"><label for="dp">Department</label><input id="dp" type="text" formControlName="department" /></div>
            <div class="field full"><label for="mg">Reporting manager</label><select id="mg" formControlName="reportingManagerId" data-testid="user-manager"><option value="">None</option>@for (m of managers(); track m.id) { @if (m.id !== editing()?.id) { <option [value]="m.id">{{ m.fullName }} ({{ m.role }})</option> } }</select></div>
            <label class="check"><input type="checkbox" formControlName="isActive" />Account is active</label>
            <label class="check"><input type="checkbox" formControlName="isAvailable" />Available for new assignments</label>
          </form>
          <ng-container footer>
            <button class="btn" type="button" (click)="editing.set(undefined)">Cancel</button>
            <button class="btn primary" type="submit" form="user-form" [disabled]="busy()" data-testid="user-save">@if (busy()) { <span class="spinner"></span> }Save</button>
          </ng-container>
        </app-modal>
      }

      @if (mapUser(); as mu) {
        <app-modal [title]="'Request types for ' + mu.fullName" (closed)="mapUser.set(null)">
          <p class="muted small">New requests of a ticked type can be assigned to this person automatically.</p>
          @for (s of subs(); track s.id) {
            <label class="check"><input type="checkbox" [checked]="picked().has(s.id)" (change)="tick(s.id, $event)" [attr.data-testid]="'map-sub-' + s.name" />{{ s.name }}</label>
          }
          <ng-container footer>
            <button class="btn" type="button" (click)="mapUser.set(null)">Cancel</button>
            <button class="btn primary" type="button" [disabled]="busy()" (click)="saveMap()" data-testid="map-save">Save</button>
          </ng-container>
        </app-modal>
      }
    </div>`,
  styles: [`.filters { display: flex; gap: 10px; padding: 14px 16px; border-bottom: 1px solid var(--line-2); } .filters .field { width: 180px; } .filters .field.grow { flex: 1; width: auto; } .actions { text-align: right; white-space: nowrap; } .actions .btn { margin-left: 6px; }`]
})
export class UsersComponent {
  private api = inject(AdminApi);
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);
  private destroyRef = inject(DestroyRef);

  roles = ROLES;
  data = signal<Paged<ManagedUser> | null>(null);
  error = signal('');
  managers = signal<ManagedUser[]>([]);
  subs = signal<SubCategory[]>([]);
  editing = signal<ManagedUser | null | undefined>(undefined);
  mapUser = signal<ManagedUser | null>(null);
  picked = signal<Set<string>>(new Set());
  formError = signal('');
  busy = signal(false);
  private page = 1;

  filter = this.fb.nonNullable.group({ search: '', role: '' });
  form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email]],
    password: [''], role: ['Requester'], department: [''], reportingManagerId: [''], isActive: true, isAvailable: true
  });

  constructor() {
    this.load();
    this.api.subCategories(true).subscribe({ next: s => this.subs.set(s), error: () => undefined });
    this.api.users({ pageSize: 100, isActive: true }).subscribe({ next: u => this.managers.set(u.items.filter(x => x.role === 'HR Manager' || x.role === 'Admin')), error: () => undefined });
    this.filter.valueChanges.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => { this.page = 1; this.load(); });
  }

  load() {
    this.error.set('');
    const f = this.filter.getRawValue();
    this.api.users({ search: f.search.trim(), role: f.role, page: this.page, pageSize: 10 }).subscribe({ next: d => this.data.set(d), error: e => this.error.set(toApiError(e).message) });
  }
  go(p: number) { this.page = p; this.load(); }

  bad(n: string) { const c = this.form.get(n)!; return c.invalid && (c.touched || c.dirty); }
  err(n: string, fallback: string) { return this.form.get(n)!.errors?.['server'] ?? fallback; }

  edit(u: ManagedUser | null) {
    this.formError.set('');
    const pw = this.form.controls.password;
    pw.setValidators(u ? [Validators.minLength(8)] : [Validators.required, Validators.minLength(8)]);
    this.form.reset(u
      ? { fullName: u.fullName, email: u.email, password: '', role: u.role, department: u.department ?? '', reportingManagerId: u.reportingManagerId ?? '', isActive: u.isActive, isAvailable: u.isAvailable }
      : { fullName: '', email: '', password: '', role: 'Requester', department: '', reportingManagerId: '', isActive: true, isAvailable: true });
    this.editing.set(u);
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const cur = this.editing();
    this.busy.set(true); this.formError.set('');
    const req = cur
      ? this.api.updateUser(cur.id, { fullName: v.fullName.trim(), role: v.role as Role, department: v.department.trim(), reportingManagerId: v.reportingManagerId || null, isActive: v.isActive, isAvailable: v.isAvailable, newPassword: v.password || undefined })
      : this.api.createUser({ fullName: v.fullName.trim(), email: v.email.trim(), password: v.password, role: v.role as Role, department: v.department.trim(), reportingManagerId: v.reportingManagerId || null, isAvailable: v.isAvailable });
    req.subscribe({
      next: () => { this.busy.set(false); this.editing.set(undefined); this.toast.success(cur ? 'User updated' : 'User created'); this.load(); },
      error: e => { this.busy.set(false); this.formError.set(applyServerErrors(this.form, toApiError(e), { newPassword: 'password' }).join(' ')); }
    });
  }

  unlock(u: ManagedUser) {
    this.api.unlock(u.id).subscribe({ next: () => { this.toast.success(`${u.fullName} can sign in again`); this.load(); }, error: e => this.toast.error(toApiError(e).message) });
  }

  mapping(u: ManagedUser) { this.picked.set(new Set(u.subCategoryIds)); this.mapUser.set(u); }
  tick(id: string, ev: Event) {
    const next = new Set(this.picked());
    (ev.target as HTMLInputElement).checked ? next.add(id) : next.delete(id);
    this.picked.set(next);
  }
  saveMap() {
    this.busy.set(true);
    this.api.setUserSubCategories(this.mapUser()!.id, [...this.picked()]).subscribe({
      next: () => { this.busy.set(false); this.mapUser.set(null); this.toast.success('Request types saved'); this.load(); },
      error: e => { this.busy.set(false); this.toast.error(toApiError(e).message); }
    });
  }
}
