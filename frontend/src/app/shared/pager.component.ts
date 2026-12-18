import { Component, computed, input, output } from '@angular/core';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-pager',
  standalone: true,
  imports: [IconComponent],
  template: `
    <div class="pager">
      <span class="muted small">{{ from() }} to {{ to() }} of {{ total() }}</span>
      <div class="row">
        <button class="btn sm" type="button" [disabled]="page() <= 1" (click)="pageChange.emit(page() - 1)" data-testid="pager-prev"><app-icon name="left" [size]="14" />Previous</button>
        <span class="small">Page {{ page() }} of {{ pages() }}</span>
        <button class="btn sm" type="button" [disabled]="page() >= pages()" (click)="pageChange.emit(page() + 1)" data-testid="pager-next">Next<app-icon name="right" [size]="14" /></button>
      </div>
    </div>`,
  styles: [`.pager { display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; border-top: 1px solid var(--line-2); gap: 12px; flex-wrap: wrap; }`]
})
export class PagerComponent {
  page = input.required<number>();
  pageSize = input.required<number>();
  total = input.required<number>();
  pageChange = output<number>();
  pages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));
  from = computed(() => (this.total() === 0 ? 0 : (this.page() - 1) * this.pageSize() + 1));
  to = computed(() => Math.min(this.total(), this.page() * this.pageSize()));
}
