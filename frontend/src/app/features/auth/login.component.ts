import { Component, OnDestroy, OnInit, inject, signal, computed } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DEMO_ACCOUNTS, DEMO_PASSWORD, SHOW_DEMO_ACCOUNTS } from '../../core/config';
import { toApiError } from '../../core/http';
import { IconComponent } from '../../shared/icon.component';
import { ThemeToggleComponent } from '../../shared/theme-toggle.component';

type AuthView = 'signin' | 'request' | 'sent' | 'reset' | 'invalid-token' | 'success';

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
        <div class="box" aria-live="polite">
          @if (view() === 'signin') {
            <form [formGroup]="form" (ngSubmit)="submit()" class="flow-view" novalidate>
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
                  <button type="button" class="visibility-toggle" (click)="show.set(!show())" [attr.aria-label]="show() ? 'Hide password' : 'Show password'" [attr.aria-pressed]="show()" data-testid="toggle-password">
                    <app-icon [name]="show() ? 'eye-off' : 'eye'" />
                  </button>
                </div>
                @if (invalid('password')) { <span class="error">Enter your password.</span> }
                <button type="button" class="text-link forgot-link" (click)="openRequest()">Forgot password?</button>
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
          } @else if (view() === 'request') {
            <form [formGroup]="requestForm" (ngSubmit)="requestReset()" class="flow-view" novalidate>
              <h2>Reset your password</h2>
              <p class="muted">Enter your work email and we'll send you a link to reset your password.</p>

              @if (resetError()) { <div class="banner error" role="alert"><app-icon name="alert" />{{ resetError() }}</div> }

              <div class="field" [class.invalid]="requestEmailInvalid()">
                <label for="reset-email">Work Email</label>
                <input id="reset-email" type="email" formControlName="email" autocomplete="email" placeholder="you@company.com" />
                @if (requestEmailInvalid()) {
                  <span class="error">{{ requestForm.controls.email.errors?.['required'] ? 'Enter your work email.' : 'Enter a valid email address.' }}</span>
                }
              </div>

              <button class="btn primary block" type="submit" [disabled]="busy()">
                @if (busy()) { <span class="spinner"></span> }Send reset link
              </button>
              <button type="button" class="text-link back-link" (click)="showSignIn()">← Back to sign in</button>
            </form>
          } @else if (view() === 'sent') {
            <section class="flow-view confirmation" aria-labelledby="check-email-title">
              <div class="state-icon"><app-icon name="mail-check" [size]="26" /></div>
              <h2 id="check-email-title">Check your email</h2>
              <p class="muted">If an account exists for <strong>{{ resetEmail() }}</strong>, we've sent a password reset link.</p>
              @if (resetError()) { <div class="banner error" role="alert"><app-icon name="alert" />{{ resetError() }}</div> }
              <button class="btn block" type="button" (click)="resendLink()" [disabled]="busy() || resendSeconds() > 0">
                @if (busy()) { <span class="spinner"></span> }
                {{ resendSeconds() > 0 ? 'Resend in ' + resendSeconds() + 's' : 'Resend link' }}
              </button>
              <button type="button" class="text-link back-link" (click)="showSignIn()">Back to sign in</button>
            </section>
          } @else if (view() === 'reset') {
            <form [formGroup]="resetForm" (ngSubmit)="updatePassword()" class="flow-view" novalidate>
              <h2>Choose a new password</h2>
              <p class="muted">Create a strong password for your HR HelpDesk account.</p>
              @if (resetError()) { <div class="banner error" role="alert"><app-icon name="alert" />{{ resetError() }}</div> }

              <div class="field" [class.invalid]="resetForm.controls.newPassword.invalid && resetForm.controls.newPassword.touched">
                <label for="new-password">New password</label>
                <div class="pw">
                  <input id="new-password" [type]="showNewPassword() ? 'text' : 'password'" formControlName="newPassword" autocomplete="new-password" (input)="updatePasswordChecks()" />
                  <button type="button" class="visibility-toggle" (click)="showNewPassword.set(!showNewPassword())" [attr.aria-label]="showNewPassword() ? 'Hide new password' : 'Show new password'" [attr.aria-pressed]="showNewPassword()">
                    <app-icon [name]="showNewPassword() ? 'eye-off' : 'eye'" />
                  </button>
                </div>
                <ul class="requirements" aria-label="Password requirements">
                  @for (rule of passwordChecks(); track rule.label) {
                    <li [class.satisfied]="rule.met"><app-icon [name]="rule.met ? 'check' : 'x'" [size]="14" />{{ rule.label }}</li>
                  }
                </ul>
              </div>

              <div class="field" [class.invalid]="confirmPasswordInvalid()">
                <label for="confirm-password">Confirm password</label>
                <div class="pw">
                  <input id="confirm-password" [type]="showConfirmPassword() ? 'text' : 'password'" formControlName="confirmPassword" autocomplete="new-password" />
                  <button type="button" class="visibility-toggle" (click)="showConfirmPassword.set(!showConfirmPassword())" [attr.aria-label]="showConfirmPassword() ? 'Hide confirmation password' : 'Show confirmation password'" [attr.aria-pressed]="showConfirmPassword()">
                    <app-icon [name]="showConfirmPassword() ? 'eye-off' : 'eye'" />
                  </button>
                </div>
                @if (confirmPasswordInvalid()) { <span class="error">Passwords do not match.</span> }
              </div>

              <button class="btn primary block" type="submit" [disabled]="busy() || !canUpdatePassword()">
                @if (busy()) { <span class="spinner"></span> }Update password
              </button>
              <button type="button" class="text-link back-link" (click)="showSignIn()">← Back to sign in</button>
            </form>
          } @else if (view() === 'invalid-token') {
            <section class="flow-view confirmation" aria-labelledby="invalid-link-title">
              <div class="state-icon warning-icon"><app-icon name="alert" [size]="25" /></div>
              <h2 id="invalid-link-title">This link can’t be used</h2>
              <p class="muted">This password reset link is invalid or has expired. Request a new link to continue.</p>
              <button class="btn primary block" type="button" (click)="requestAnotherLink()">Request a new link</button>
              <button type="button" class="text-link back-link" (click)="showSignIn()">Back to sign in</button>
            </section>
          } @else {
            <section class="flow-view confirmation" aria-labelledby="password-updated-title">
              <div class="state-icon"><app-icon name="check-circle" [size]="26" /></div>
              <h2 id="password-updated-title">Password updated successfully</h2>
              <p class="muted">Your new password is ready to use.</p>
              <button class="btn primary block" type="button" (click)="showSignIn()">Sign in with new password</button>
            </section>
          }
        </div>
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
    .box { width: min(400px, 100%); }
    .flow-view { display: flex; flex-direction: column; gap: 16px; animation: flow-in .18s ease both; }
    @keyframes flow-in { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }
    .pw { position: relative; }
    .pw input { width: 100%; padding-right: 48px; }
    .visibility-toggle { position: absolute; top: 3px; right: 3px; width: 34px; height: 34px; display: grid; place-items: center; padding: 0; border: 0; border-radius: 7px; color: var(--muted); background: transparent; cursor: pointer; }
    .visibility-toggle:hover { color: var(--brand-d); background: var(--slate-soft); }
    .text-link { border: 0; background: transparent; padding: 0; color: var(--brand-d); font: inherit; font-weight: 600; cursor: pointer; }
    .text-link:hover { color: var(--brand); text-decoration: underline; }
    .forgot-link { align-self: flex-end; font-size: .84rem; margin-top: -6px; }
    .back-link { align-self: center; font-size: .9rem; }
    .demo { border-top: 1px solid var(--line); padding-top: 16px; display: flex; flex-direction: column; gap: 8px; }
    .demo .btn { transition: background .16s ease-out, border-color .16s ease-out, color .16s ease-out, box-shadow .16s ease-out; }
    .demo .btn.selected { color: var(--brand-d); border-color: var(--brand); background: var(--brand-soft); box-shadow: 0 0 0 2px color-mix(in srgb, var(--brand) 12%, transparent); }
    .flow-view > .btn.primary { transition: background .16s ease-out, box-shadow .16s ease-out, transform .16s ease-out; }
    .flow-view > .btn.primary:hover:not(:disabled) { box-shadow: 0 5px 14px color-mix(in srgb, var(--brand) 24%, transparent); transform: translateY(-1px); }
    .confirmation { align-items: stretch; }
    .confirmation h2, .confirmation > p { text-align: center; }
    .state-icon { width: 56px; height: 56px; align-self: center; display: grid; place-items: center; border-radius: 50%; color: var(--green-text); background: var(--green-soft); margin-bottom: 2px; }
    .warning-icon { color: var(--amber-text); background: var(--amber-soft); }
    .confirmation strong { color: var(--ink); overflow-wrap: anywhere; }
    .requirements { list-style: none; display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px; margin: 0; padding: 2px 0 0; color: var(--muted); font-size: .78rem; }
    .requirements li { display: flex; align-items: center; gap: 5px; }
    .requirements li.satisfied { color: var(--green-text); }
    .requirements li:not(.satisfied) app-icon { opacity: .65; }
    @media (max-width: 900px) { .wrap { grid-template-columns: 1fr; } .hero { padding: 88px 24px 32px; justify-content: center; } .logo { left: 24px; top: 28px; } .stack-demo { display: none; } .login-theme-toggle { top: 18px; right: 18px; } }
    @media (prefers-reduced-motion: reduce) { .tkt, .flow-view { animation: none; } }
  `]
})
export class LoginComponent implements OnInit, OnDestroy {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  demo = SHOW_DEMO_ACCOUNTS;
  accounts = DEMO_ACCOUNTS;
  pw = DEMO_PASSWORD;
  view = signal<AuthView>('signin');
  busy = signal(false);
  show = signal(false);
  showNewPassword = signal(false);
  showConfirmPassword = signal(false);
  error = signal('');
  resetError = signal('');
  selectedDemo = signal('');
  resetEmail = signal('');
  resendSeconds = signal(0);
  passwordValue = signal('');
  resetToken = '';
  private countdownInterval: ReturnType<typeof setInterval> | null = null;

  passwordChecks = computed(() => {
    const password = this.passwordValue();
    return [
      { label: '8 or more characters', met: password.length >= 8 },
      { label: 'Uppercase letter', met: /[A-Z]/.test(password) },
      { label: 'Lowercase letter', met: /[a-z]/.test(password) },
      { label: 'Number', met: /\d/.test(password) },
      { label: 'Special character', met: /[^A-Za-z0-9]/.test(password) }
    ];
  });

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required]
  });

  requestForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]]
  });

  resetForm = this.fb.nonNullable.group({
    newPassword: ['', [
      Validators.required,
      Validators.minLength(8),
      Validators.pattern(/[A-Z]/),
      Validators.pattern(/[a-z]/),
      Validators.pattern(/\d/),
      Validators.pattern(/[^A-Za-z0-9]/)
    ]],
    confirmPassword: ['', Validators.required]
  });

  ngOnInit() {
    if (this.route.snapshot.routeConfig?.path === 'reset-password') {
      this.resetToken = this.route.snapshot.queryParamMap.get('token') ?? '';
      this.resetEmail.set(this.route.snapshot.queryParamMap.get('email') ?? '');
      this.view.set(this.resetToken && this.resetEmail() ? 'reset' : 'invalid-token');
    }
  }

  ngOnDestroy() {
    this.clearCountdown();
  }

  invalid(name: 'email' | 'password') {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  requestEmailInvalid() {
    const control = this.requestForm.controls.email;
    return control.invalid && (control.touched || control.dirty);
  }

  confirmPasswordInvalid() {
    const control = this.resetForm.controls.confirmPassword;
    return control.touched && !!control.value && control.value !== this.resetForm.controls.newPassword.value;
  }

  canUpdatePassword() {
    return this.passwordChecks().every(rule => rule.met)
      && this.resetForm.controls.confirmPassword.value.length > 0
      && this.resetForm.controls.confirmPassword.value === this.resetForm.controls.newPassword.value;
  }

  updatePasswordChecks() {
    this.passwordValue.set(this.resetForm.controls.newPassword.value);
  }

  fill(email: string) {
    this.form.setValue({ email, password: DEMO_PASSWORD });
    this.error.set('');
    this.selectedDemo.set(email);
  }

  openRequest() {
    this.requestForm.controls.email.setValue(this.form.controls.email.value);
    this.resetError.set('');
    this.view.set('request');
  }

  showSignIn() {
    this.resetError.set('');
    this.error.set('');
    this.view.set('signin');
    if (this.route.snapshot.routeConfig?.path === 'reset-password') {
      this.router.navigateByUrl('/login');
    }
  }

  requestAnotherLink() {
    this.requestForm.reset({ email: this.resetEmail() });
    this.resetError.set('');
    this.view.set('request');
    if (this.route.snapshot.routeConfig?.path === 'reset-password') {
      this.router.navigateByUrl('/login');
    }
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

  requestReset() {
    this.resetError.set('');
    if (this.requestForm.invalid) { this.requestForm.markAllAsTouched(); return; }
    this.sendResetRequest();
  }

  resendLink() {
    if (this.resendSeconds() > 0 || this.busy()) return;
    this.resetError.set('');
    this.sendResetRequest();
  }

  private sendResetRequest() {
    this.busy.set(true);
    const email = this.requestForm.controls.email.value.trim();
    this.auth.requestPasswordReset(email).subscribe({
      next: () => {
        this.busy.set(false);
        this.resetEmail.set(email);
        this.view.set('sent');
        this.startCountdown();
      },
      error: err => {
        this.busy.set(false);
        this.resetError.set(toApiError(err).message);
      }
    });
  }

  updatePassword() {
    if (!this.canUpdatePassword() || this.busy()) {
      this.resetForm.markAllAsTouched();
      return;
    }

    this.resetError.set('');
    this.busy.set(true);
    this.auth.completePasswordReset(
      this.resetEmail(),
      this.resetToken,
      this.resetForm.controls.newPassword.value
    ).subscribe({
      next: () => {
        this.busy.set(false);
        this.view.set('success');
      },
      error: err => {
        this.busy.set(false);
        const apiError = toApiError(err);
        if (apiError.status === 400) {
          this.view.set('invalid-token');
        } else {
          this.resetError.set(apiError.message);
        }
      }
    });
  }

  private startCountdown() {
    this.clearCountdown();
    this.resendSeconds.set(30);
    this.countdownInterval = setInterval(() => {
      const remaining = this.resendSeconds();
      if (remaining <= 1) {
        this.clearCountdown();
        this.resendSeconds.set(0);
      } else {
        this.resendSeconds.set(remaining - 1);
      }
    }, 1000);
  }

  private clearCountdown() {
    if (this.countdownInterval !== null) {
      clearInterval(this.countdownInterval);
      this.countdownInterval = null;
    }
  }
}
