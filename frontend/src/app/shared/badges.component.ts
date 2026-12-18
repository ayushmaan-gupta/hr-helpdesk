import { Component, input } from '@angular/core';
import { Priority, RequestStatus } from '../core/models';
import { STATUS_LABEL } from '../core/labels';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  template: `<span class="badge st-{{ status() }}" [attr.data-testid]="'status-badge'">{{ label() }}</span>`
})
export class StatusBadgeComponent {
  status = input.required<RequestStatus>();
  label = () => STATUS_LABEL[this.status()];
}

@Component({
  selector: 'app-priority-badge',
  standalone: true,
  template: `<span class="badge nodot pr-{{ priority() }}" [attr.data-testid]="'priority-badge'">{{ priority() }}</span>`
})
export class PriorityBadgeComponent {
  priority = input.required<Priority>();
}
