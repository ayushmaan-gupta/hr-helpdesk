import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, SHOW_DEMO_ACCOUNTS } from '../../core/config';
import { toApiError } from '../../core/http';
import { IconComponent } from '../../shared/icon.component';
import { ThemeToggleComponent } from '../../shared/theme-toggle.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, IconComponent, ThemeToggleComponent],
  template: `
    <div class="wrap">
      <div class="login-theme-toggle"><app-theme-toggle /></div>
      <section class="hero" aria-hidden="false">
        <div class="logo"><span class="mark"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><path d="M7 5v14M17 5v14M7 12h10"/></svg></span>HR HelpDesk</div>
        <h1>Ask HR once.<br>Always know where it stands.</h1>
        <p>Letters, benefits, records and private matters in one place, with clear owners and deadlines counted in working days.</p>

        <div class="stack-demo" aria-hidden="true">
          <div class="tkt t3"><span>HR-2026-0031</span><b>Salary certificate</b><em class="b done">Resolved</em></div>
          <div class="tkt t2"><span>HR-2026-0038</span><b>Add spouse to health insurance</b><em class="b prog">In progress</em></div>
          <div class="tkt t1"><span>HR-2026-0042</span><b>Employment verification letter</b><em class="b wait">Waiting for approval</em><i>Due in 3 working days</i></div>
        </div>
      </section>

      <section class="panel">
        <form [formGroup]="form" (ngSubmit)="submit()" class="box" novalidate>
          <h2>Sign in</h2>
          <p class="muted">Use your work email to continue.</p>

          @if (error()) { <div class="banner error" role="alert" data-testid="login-error"><app-icon name="alert" />{{ error() }}</div> }

          <div class="field" [class.invalid]="invalid('email')">
            <label for="email">Email</label>
            <input id="email" type="email" formControlName="email" autocomplete="username" placeholder="you@company.com" data-testid="login-email" />
            @if (invalid('email')) { <span class="error">{{ form.controls.email.errors?.['required'] ? 'Enter your email address.' : 'Enter a valid email address.' }}</span> }
          </div>

          <div class="field" [class.invalid]="invalid('password')">
            <label for="password">Password</label>
            <div class="pw">
              <input id="password" [type]="show() ? 'text' : 'password'" formControlName="password" autocomplete="current-password" data-testid="login-password" />
              <button type="button" class="btn ghost sm" (click)="show.set(!show())" data-testid="toggle-password">{{ show() ? 'Hide' : 'Show' }}</button>
            </div>
            @if (invalid('password')) { <span class="error">Enter your password.</span> }
          </div>

          <button class="btn primary block" type="submit" [disabled]="busy()" data-testid="login-submit">
            @if (busy()) { <span class="spinner"></span> }Sign in
          </button>

          @if (demo) {
            <div class="demo">
              <span class="small muted">Demo accounts (password {{ pw }})</span>
              <div class="row">
                @for (a of accounts; track a.email) {
                  <button type="button" class="btn sm" [class.selected]="selectedDemo() === a.email" (click)="fill(a.email)" [attr.data-testid]="'demo-' + a.email.split('@')[0]" [title]="a.name">{{ a.label }}</button>
                }
              </div>
            </div>
          }
        </form>
      </section>
    </div>`,
  styles: [`
    .wrap { min-height: 100vh; display: grid; grid-template-columns: 1.1fr 1fr; background: var(--bg); }
    .login-theme-toggle { position: fixed; z-index: 20; top: 16px; right: 20px; }
    .hero { background: var(--sidebar-bg); color: var(--sidebar-copy); padding: clamp(104px, 14vh, 136px) 56px 48px; display: flex; flex-direction: column; justify-content: flex-start; gap: 22px; position: relative; overflow: hidden; }
    .logo { position: absolute; top: 8px; left: 56px; display: flex; align-items: center; gap: 10px; font-family: var(--font-head); font-weight: 700; color: var(--sidebar-strong); font-size: 1.15rem; }
    .mark { width: 34px; height: 34px; border-radius: 10px; background: var(--brand); color: var(--brand-on); display: grid; place-items: center; }
    .hero h1 { color: var(--sidebar-strong); font-size: clamp(2rem, 3.6vw, 3.2rem); line-height: 1.05; max-width: 14ch; margin-top: 0; }
    .hero p { max-width: 46ch; font-size: 1.05rem; color: var(--sidebar-muted); }
    .stack-demo { position: relative; height: 250px; margin-top: 18px; max-width: 440px; }
    .tkt { position: absolute; left: 0; right: 0; background: var(--surface-2); color: var(--text); border: 1px solid var(--line); border-radius: 14px; padding: 14px 16px; display: grid; gap: 3px; box-shadow: var(--shadow-hover); transition: translate .18s ease-out, box-shadow .18s ease-out; animation: preview-float 5s ease-in-out infinite; }
    .tkt span { font-size: .75rem; color: var(--muted); } .tkt b { font-family: var(--font-head); color: var(--ink); } .tkt i { font-size: .8rem; color: var(--coral-text); font-style: normal; font-weight: 600; }
    .tkt em { font-style: normal; font-size: .75rem; font-weight: 600; justify-self: start; padding: 2px 9px; border-radius: 999px; margin-top: 3px; }
    .done { background: var(--green-soft); color: var(--green-text); } .prog { background: var(--brand-soft); color: var(--brand-d); } .wait { background: var(--violet-soft); color: var(--violet-text); }
    .t3 { top: 0; transform: scale(.92) translateY(0); opacity: .55; animation-delay: .35s; }
    .t2 { top: 22px; transform: scale(.96); opacity: .86; animation-delay: .15s; }
    .t1 { top: 100px; }
    .stack-demo:hover .tkt { translate: 0 -3px; box-shadow: var(--shadow-modal); animation-play-state: paused; }
    @keyframes preview-float { 0%, 100% { translate: 0 0; } 50% { translate: 0 -2px; } }
    .panel { display: grid; place-items: center; padding: 32px; }
    .box { width: min(400px, 100%); display: flex; flex-direction: column; gap: 16px; }
    .pw { display: flex; gap: 6px; } .pw input { flex: 1; }
    .demo { border-top: 1px solid var(--line); padding-top: 16px; display: flex; flex-direction: column; gap: 8px; }
    .demo .btn { transition: background .16s ease-out, border-color .16s ease-out, color .16s ease-out, box-shadow .16s ease-out; }
    .demo .btn.selected { color: var(--brand-d); border-color: var(--brand); background: var(--brand-soft); box-shadow: 0 0 0 2px color-mix(in srgb, var(--brand) 12%, transparent); }
    .box > .btn.primary { transition: background .16s ease-out, box-shadow .16s ease-out, transform .16s ease-out; }
    .box > .btn.primary:hover:not(:disabled) { box-shadow: 0 5px 14px color-mix(in srgb, var(--brand) 24%, transparent); transform: translateY(-1px); }
    @media (max-width: 900px) { .wrap { grid-template-columns: 1fr; } .hero { padding: 88px 24px 32px; justify-content: center; } .logo { left: 24px; top: 28px; } .stack-demo { display: none; } .login-theme-toggle { top: 18px; right: 18px; } }
    @media (prefers-reduced-motion: reduce) { .tkt { animation: none; } }
  `]
})
export class LoginComponent {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  demo = SHOW_DEMO_ACCOUNTS;
  accounts = DEMO_ACCOUNTS;
  pw = DEMO_PASSWORD;
  busy = signal(false);
  show = signal(false);
  error = signal('');
  selectedDemo = signal('');

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required]
  });

  invalid(name: 'email' | 'password') {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  fill(email: string) {
    this.form.setValue({ email, password: DEMO_PASSWORD });
    this.error.set('');
    this.selectedDemo.set(email);
  }

  submit() {
    this.error.set('');
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.busy.set(true);
    const { email, password } = this.form.getRawValue();
    this.auth.login(email.trim(), password).subscribe({
      next: res => {
        this.auth.accept(res);
        const back = this.route.snapshot.queryParamMap.get('returnUrl');
        this.router.navigateByUrl(back && back.startsWith('/') ? back : this.auth.landing());
      },
      error: err => { this.busy.set(false); this.error.set(toApiError(err).message); }
    });
  }
}
