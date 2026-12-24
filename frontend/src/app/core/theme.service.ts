import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

export type AppTheme = 'light' | 'dark';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly window = this.document.defaultView;
  private readonly systemPreference = this.window?.matchMedia('(prefers-color-scheme: dark)') ?? null;
  private readonly storedPreference = this.readStoredPreference();
  private hasUserPreference = this.storedPreference !== null;

  readonly theme = signal<AppTheme>(this.storedPreference ?? (this.systemPreference?.matches ? 'dark' : 'light'));
  readonly isDark = computed(() => this.theme() === 'dark');

  constructor() {
    this.apply(this.theme());
    this.systemPreference?.addEventListener('change', this.onSystemPreferenceChange);
    this.destroyRef.onDestroy(() => this.systemPreference?.removeEventListener('change', this.onSystemPreferenceChange));
  }

  toggle() {
    this.setTheme(this.isDark() ? 'light' : 'dark');
  }

  private setTheme(theme: AppTheme) {
    this.theme.set(theme);
    this.apply(theme);
    this.hasUserPreference = true;
    try {
      this.window?.localStorage.setItem('hr-helpdesk-theme', theme);
    } catch {
      // Keep the selected theme for this session when browser storage is unavailable.
    }
  }

  private apply(theme: AppTheme) {
    this.document.documentElement.setAttribute('data-theme', theme);
  }

  private readStoredPreference(): AppTheme | null {
    try {
      const value = this.window?.localStorage.getItem('hr-helpdesk-theme');
      return value === 'light' || value === 'dark' ? value : null;
    } catch {
      return null;
    }
  }

  private readonly onSystemPreferenceChange = (event: MediaQueryListEvent) => {
    if (!this.hasUserPreference) {
      const theme = event.matches ? 'dark' : 'light';
      this.theme.set(theme);
      this.apply(theme);
    }
  };
}
