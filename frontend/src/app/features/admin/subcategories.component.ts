import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AdminApi } from '../../core/api';
import { applyServerErrors, toApiError } from '../../core/http';
import { FORM_ICON, PRIORITIES } from '../../core/labels';
import { FormType, SaveSubCategory, SubCategory } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { PriorityBadgeComponent } from '../../shared/badges.component';
import { IconComponent } from '../../shared/icon.component';
import { ModalComponent } from '../../shared/modal.component';

const FORM_TYPES: { value: FormType; label: string }[] = [
  { value: 'Generic', label: 'Standard form' }, { value: 'EmploymentLetter', label: 'Employment letter form' },
  { value: 'RecordUpdate', label: 'Record update form' }, { value: 'AttendanceCorrection', label: 'Attendance correction form' }, { value: 'Grievance', label: 'Confidential grievance form' }
];

@Component({
  selector: 'app-subcategories',
  standalone: true,
  imports: [ReactiveFormsModule, IconComponent, PriorityBadgeComponent, ModalComponent],
  template: `
    <div class="page">
      <div class="page-head"><div><h1>Request types</h1><p>The sub-categories employees choose from, with their default priority, deadline and rules.</p></div>
        <button class="btn primary" type="button" (click)="edit(null)" data-testid="add-subcategory"><app-icon name="plus" />Add request type</button></div>

      @if (error()) { <div class="banner error">{{ error() }}</div> }
      <div class="grid" data-testid="subcategory-list">
        @for (s of items(); track s.id) {
          <article class="card card-pad stack" [class.off]="!s.isActive" [attr.data-testid]="'sub-' + s.name">
            <div class="row"><span class="ico"><app-icon [name]="icon[s.formType]" [size]="18" /></span><h3 style="flex:1">{{ s.name }}</h3>
              @if (!s.isActive) { <span class="chip">Inactive</span> }</div>
            <p class="muted small">{{ s.description }}</p>
            <div class="row"><app-priority-badge [priority]="s.defaultPriority" /><span class="chip">{{ s.slaWorkingDays }} working days</span>
              @if (s.requiresApproval) { <span class="chip violet">Approval</span> }
              @if (s.isConfidential) { <span class="chip violet">Confidential</span> }
              @if (s.requiresAttachment) { <span class="chip">Document required</span> }</div>
            <div class="row" style="margin-top:auto">
              <button class="btn sm" type="button" (click)="edit(s)" [attr.data-testid]="'edit-' + s.name"><app-icon name="edit" [size]="14" />Edit</button>
              <button class="btn sm ghost" type="button" (click)="toggle(s)">{{ s.isActive ? 'Deactivate' : 'Activate' }}</button>
            </div>
          </article>
        } @empty { @for (i of [1,2,3]; track i) { <div class="card card-pad"><div class="skeleton" style="height:110px"></div></div> } }
      </div>

      @if (editing() !== undefined) {
        <app-modal [title]="editing() ? 'Edit request type' : 'Add request type'" [width]="620" (closed)="editing.set(undefined)">
          <form id="sub-form" [formGroup]="form" (ngSubmit)="save()" class="form-grid" novalidate>
            @if (formError()) { <div class="banner error full">{{ formError() }}</div> }
            <div class="field full" [class.invalid]="bad('name')"><label for="s-name">Name</label><input id="s-name" type="text" formControlName="name" data-testid="sub-name" />
              @if (bad('name')) { <span class="error">{{ form.controls.name.errors?.['server'] ?? 'Enter a name (up to 100 characters).' }}</span> }</div>
            <div class="field full" [class.invalid]="bad('description')"><label for="s-desc">Description</label><textarea id="s-desc" rows="3" formControlName="description" data-testid="sub-description"></textarea>
              @if (bad('description')) { <span class="error">Enter a short description (up to 500 characters).</span> }</div>
            <div class="field"><label for="s-pr">Default priority</label><select id="s-pr" formControlName="defaultPriority" data-testid="sub-priority">@for (p of priorities; track p) { <option [value]="p">{{ p }}</option> }</select></div>
            <div class="field" [class.invalid]="bad('slaWorkingDays')"><label for="s-sla">Deadline in working days</label><input id="s-sla" type="number" min="1" max="60" formControlName="slaWorkingDays" data-testid="sub-sla" />
              @if (bad('slaWorkingDays')) { <span class="error">Use 1 to 60 days.</span> }</div>
            <div class="field full"><label for="s-form">Form</label><select id="s-form" formControlName="formType" data-testid="sub-form">@for (f of formTypes; track f.value) { <option [value]="f.value">{{ f.label }}</option> }</select></div>
            <label class="check full"><input type="checkbox" formControlName="requiresApproval" />HR Manager approval is required before work starts</label>
            <label class="check full"><input type="checkbox" formControlName="isConfidential" />Confidential: restricted visibility, masked emails, never sent to AI</label>
            <label class="check full"><input type="checkbox" formControlName="requiresAttachment" />A supporting document is required</label>
          </form>
          <ng-container footer>
            <button class="btn" type="button" (click)="editing.set(undefined)">Cancel</button>
            <button class="btn primary" type="submit" form="sub-form" [disabled]="busy()" data-testid="sub-save">@if (busy()) { <span class="spinner"></span> }Save</button>
          </ng-container>
        </app-modal>
      }
    </div>`,
  styles: [`.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px; } .off { opacity: .65; } .ico { width: 34px; height: 34px; border-radius: 10px; background: var(--brand-soft); color: var(--brand-d); display: grid; place-items: center; }`]
})
export class SubCategoriesComponent {
  private api = inject(AdminApi);
  private fb = inject(FormBuilder);
  private toast = inject(ToastService);

  items = signal<SubCategory[]>([]);
  error = signal('');
  editing = signal<SubCategory | null | undefined>(undefined);
  formError = signal('');
  busy = signal(false);
  icon = FORM_ICON;
  priorities = PRIORITIES;
  formTypes = FORM_TYPES;

  form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    description: ['', [Validators.required, Validators.maxLength(500)]],
    defaultPriority: ['Medium'], slaWorkingDays: [3, [Validators.required, Validators.min(1), Validators.max(60)]],
    formType: ['Generic'], requiresApproval: false, isConfidential: false, requiresAttachment: false
  });

  constructor() { this.load(); }

  load() { this.api.subCategories(true).subscribe({ next: s => this.items.set(s), error: e => this.error.set(toApiError(e).message) }); }
  bad(n: string) { const c = this.form.get(n)!; return c.invalid && (c.touched || c.dirty); }

  edit(s: SubCategory | null) {
    this.formError.set('');
    this.form.reset(s ? { ...s } : { name: '', description: '', defaultPriority: 'Medium', slaWorkingDays: 3, formType: 'Generic', requiresApproval: false, isConfidential: false, requiresAttachment: false });
    this.editing.set(s);
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const dto = this.form.getRawValue() as unknown as SaveSubCategory;
    const cur = this.editing();
    this.busy.set(true); this.formError.set('');
    (cur ? this.api.updateSubCategory(cur.id, dto) : this.api.createSubCategory(dto)).subscribe({
      next: () => { this.busy.set(false); this.editing.set(undefined); this.toast.success(cur ? 'Request type updated' : 'Request type added'); this.load(); },
      error: e => { this.busy.set(false); this.formError.set(applyServerErrors(this.form, toApiError(e)).join(' ')); }
    });
  }

  toggle(s: SubCategory) {
    this.api.setSubCategoryActive(s.id, !s.isActive).subscribe({
      next: () => { this.toast.success(s.isActive ? 'Deactivated. It no longer appears on the request form.' : 'Activated'); this.load(); },
      error: e => this.toast.error(toApiError(e).message)
    });
  }
}
