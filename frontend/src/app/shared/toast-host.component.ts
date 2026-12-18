import { Component, inject } from '@angular/core';
import { ToastService } from '../core/toast.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-toast-host',
  standalone: true,
  imports: [IconComponent],
  template: `
    <div class="host" aria-live="polite">
      @for (t of toast.toasts(); track t.id) {
        <div class="toast {{ t.type }}" role="status" data-testid="toast">
          <app-icon [name]="t.type === 'success' ? 'check' : t.type === 'error' ? 'alert' : 'info'" />
          <span>{{ t.text }}</span>
          <button type="button" (click)="toast.dismiss(t.id)" aria-label="Dismiss"><app-icon name="x" [size]="14" /></button>
        </div>
      }
    </div>`,
  styles: [`
    .host { position: fixed; right: 20px; bottom: 20px; display: flex; flex-direction: column; gap: 10px; z-index: 80; max-width: min(420px, calc(100vw - 40px)); }
    .toast { display: flex; align-items: flex-start; gap: 10px; padding: 12px 14px; border-radius: 12px; background: var(--ink); color: #fff; box-shadow: 0 10px 30px rgba(13,42,46,.3); animation: in .2s ease; font-weight: 500; }
    .toast.success app-icon { color: #6fe0b0; } .toast.error { background: #7d2415; } .toast.error app-icon { color: #ffb4a6; } .toast.info app-icon { color: #9fd0ff; }
    .toast span { flex: 1; } button { background: none; border: 0; color: inherit; opacity: .7; padding: 2px; } button:hover { opacity: 1; }
    @keyframes in { from { transform: translateY(8px); opacity: 0; } }
  `]
})
export class ToastHostComponent { toast = inject(ToastService); }
