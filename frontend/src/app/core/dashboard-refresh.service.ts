import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class DashboardRefreshService {
  private readonly changes = new Subject<void>();
  readonly changes$ = this.changes.asObservable();

  notifyChanged() { this.changes.next(); }
}
