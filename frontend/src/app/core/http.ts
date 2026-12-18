import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { ToastService } from './toast.service';
import { ApiError } from './models';
import { FormGroup } from '@angular/forms';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const toast = inject(ToastService);
  const router = inject(Router);
  const token = auth.token();

  const authed = token && req.url.startsWith('/api')
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(authed).pipe(
    catchError((err: HttpErrorResponse) => {
      // Any 401 on a protected call means the session is gone.
      if (err.status === 401 && !req.url.endsWith('/auth/login') && auth.isLoggedIn()) {
        toast.info('Your session ended. Please sign in again.');
        auth.logout(router.url);
      }
      return throwError(() => err);
    })
  );
};

export function toApiError(err: unknown): ApiError {
  const e = err as HttpErrorResponse;
  const body = e?.error as Partial<ApiError> | null;
  if (e?.status === 0) return { status: 0, code: 'offline', message: 'Cannot reach the server. Check your connection and try again.' };
  if (body && typeof body === 'object' && body.message) return body as ApiError;
  if (e?.status === 429) return { status: 429, code: 'rate_limited', message: 'Too many attempts. Wait a minute and try again.' };
  if (e?.status === 403) return { status: 403, code: 'forbidden', message: 'You do not have permission to do that.' };
  if (e?.status === 404) return { status: 404, code: 'not_found', message: 'We could not find that.' };
  return { status: e?.status ?? 500, code: 'error', message: 'Something went wrong. Please try again.' };
}

/** Puts server field errors on the matching form controls. Returns messages that did not match any control. */
export function applyServerErrors(form: FormGroup, err: ApiError, aliases: Record<string, string> = {}): string[] {
  const leftovers: string[] = [];
  const fields = err.errors ?? {};
  for (const [key, msgs] of Object.entries(fields)) {
    const name = aliases[key] ?? key.replace(/^details\./, '');
    const control = form.get(name);
    if (control) {
      control.setErrors({ server: msgs[0] });
      control.markAsTouched();
    } else {
      leftovers.push(...msgs);
    }
  }
  if (!Object.keys(fields).length) leftovers.push(err.message);
  return leftovers;
}
