import { Injectable, signal } from '@angular/core';

export interface Toast { id: number; type: 'success' | 'error' | 'info'; text: string; }

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<Toast[]>([]);
  private seq = 0;

  success(text: string) { this.push('success', text); }
  error(text: string) { this.push('error', text, 7000); }
  info(text: string) { this.push('info', text); }

  dismiss(id: number) { this.toasts.update(t => t.filter(x => x.id !== id)); }

  private push(type: Toast['type'], text: string, ms = 4200) {
    const id = ++this.seq;
    this.toasts.update(t => [...t, { id, type, text }]);
    setTimeout(() => this.dismiss(id), ms);
  }
}
