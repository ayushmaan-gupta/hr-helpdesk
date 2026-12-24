import { Component, computed, input } from '@angular/core';
import { initials } from '../core/labels';

const TONES = ['var(--avatar-1)', 'var(--avatar-2)', 'var(--avatar-3)', 'var(--avatar-4)', 'var(--avatar-5)', 'var(--avatar-6)', 'var(--avatar-7)'];

@Component({
  selector: 'app-avatar',
  standalone: true,
  template: `<span class="av" [style.width.px]="size()" [style.height.px]="size()" [style.fontSize.px]="size() * .4" [style.background]="tone()">{{ text() }}</span>`,
  styles: [`.av { display: inline-grid; place-items: center; border-radius: 50%; color: var(--sidebar-strong); font-weight: 600; flex: none; letter-spacing: .02em; }`]
})
export class AvatarComponent {
  name = input.required<string>();
  size = input(30);
  text = computed(() => initials(this.name()));
  tone = computed(() => {
    let h = 0;
    for (const c of this.name()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return TONES[h % TONES.length];
  });
}
