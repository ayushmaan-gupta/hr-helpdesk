import { Component, HostListener, input, output } from '@angular/core';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-modal',
  standalone: true,
  imports: [IconComponent],
  template: `
    <div class="backdrop" (click)="closed.emit()" data-testid="modal-backdrop">
      <div class="dialog" [style.maxWidth.px]="width()" role="dialog" aria-modal="true" [attr.aria-label]="title()" (click)="$event.stopPropagation()">
        <header>
          <h2>{{ title() }}</h2>
          <button class="btn ghost sm" type="button" (click)="closed.emit()" aria-label="Close" data-testid="modal-close"><app-icon name="x" /></button>
        </header>
        <div class="body"><ng-content /></div>
        <footer><ng-content select="[footer]" /></footer>
      </div>
    </div>`,
  styles: [`
    .backdrop { position: fixed; inset: 0; background: var(--overlay-strong); display: grid; place-items: center; padding: 20px; z-index: 50; animation: fade .15s ease; }
    .dialog { background: var(--surface); border: 1px solid var(--line); border-radius: 16px; width: 100%; max-height: 90vh; display: flex; flex-direction: column; box-shadow: var(--shadow-modal); animation: rise .18s ease; }
    header { display: flex; align-items: center; justify-content: space-between; padding: 18px 22px 8px; }
    .body { padding: 8px 22px 18px; overflow: auto; display: flex; flex-direction: column; gap: 14px; }
    footer { padding: 14px 22px; border-top: 1px solid var(--line-2); display: flex; justify-content: flex-end; gap: 10px; }
    footer:empty { display: none; }
    @keyframes fade { from { opacity: 0; } }
    @keyframes rise { from { transform: translateY(10px); opacity: 0; } }
  `]
})
export class ModalComponent {
  title = input.required<string>();
  width = input(520);
  closed = output<void>();

  @HostListener('document:keydown.escape') onEsc() { this.closed.emit(); }
}
