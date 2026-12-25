import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthResponse, Role, UserProfile } from './models';

const TOKEN_KEY = 'hd_token';
const USER_KEY = 'hd_user';
const EXP_KEY = 'hd_exp';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);

  readonly user = signal<UserProfile | null>(null);
  readonly token = signal<string | null>(null);
  readonly role = computed<Role | null>(() => this.user()?.role ?? null);
  readonly isLoggedIn = computed(() => !!this.token() && !!this.user());

  constructor() {
    try {
      const exp = Number(localStorage.getItem(EXP_KEY) ?? 0);
      const token = localStorage.getItem(TOKEN_KEY);
      const user = localStorage.getItem(USER_KEY);
      if (token && user && exp > Date.now()) {
        this.token.set(token);
        this.user.set(JSON.parse(user));
      } else {
        this.clear();
      }
    } catch { this.clear(); }
  }

  login(email: string, password: string) {
    return this.http.post<AuthResponse>('/api/auth/login', { email, password });
  }

  requestPasswordReset(email: string) {
    return this.http.post<void>('/api/auth/password-reset', { email });
  }

  completePasswordReset(email: string, token: string, newPassword: string) {
    return this.http.post<void>('/api/auth/password-reset/complete', { email, token, newPassword });
  }

  accept(res: AuthResponse) {
    localStorage.setItem(TOKEN_KEY, res.token);
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    localStorage.setItem(EXP_KEY, String(new Date(res.expiresAtUtc).getTime()));
    this.token.set(res.token);
    this.user.set(res.user);
  }

  /** Removes the token and stored user, then goes to the login page. */
  logout(returnUrl?: string) {
    if (this.token()) this.http.post('/api/auth/logout', {}).subscribe({ error: () => undefined });
    this.clear();
    this.router.navigate(['/login'], returnUrl ? { queryParams: { returnUrl } } : {});
  }

  hasRole(...roles: Role[]) { const r = this.role(); return !!r && roles.includes(r); }

  landing(): string {
    switch (this.role()) {
      case 'Admin': return '/admin/dashboard';
      case 'Assignee': return '/assigned';
      case 'Manager': return '/approvals';
      default: return '/my-requests';
    }
  }

  private clear() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(EXP_KEY);
    this.token.set(null);
    this.user.set(null);
  }
}
