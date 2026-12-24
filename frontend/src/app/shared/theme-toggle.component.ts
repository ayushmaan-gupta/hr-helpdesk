import { Component, inject } from '@angular/core';
import { ThemeService } from '../core/theme.service';
import { IconComponent } from './icon.component';

@Component({
  selector: 'app-theme-toggle',
  standalone: true,
  imports: [IconComponent],
  template: `
    <button
      class="btn ghost sm theme-toggle"
      type="button"
      (click)="theme.toggle()"
      [attr.aria-label]="theme.isDark() ? 'Switch to light theme' : 'Switch to dark theme'"
      [attr.title]="theme.isDark() ? 'Switch to light theme' : 'Switch to dark theme'"
      [attr.aria-pressed]="theme.isDark()"
      data-testid="theme-toggle">
      <app-icon [name]="theme.isDark() ? 'sun' : 'moon'" [size]="18" />
    </button>
  `,
  styles: [`
    .theme-toggle { width: 36px; padding: 0; color: var(--ink); }
    :host-context(.login-theme-toggle) .theme-toggle { width: 40px; height: 40px; border: 1px solid var(--line); border-radius: 50%; background: var(--surface); box-shadow: var(--shadow); }
  `]
})
export class ThemeToggleComponent {
  readonly theme = inject(ThemeService);
}
