import { Component, computed, input } from '@angular/core';
import { initials } from '../core/labels';

const TONES = ['#0e8a83', '#3a63d8', '#6d5bd0', '#c98512', '#278a56', '#d1512f', '#1e4f55'];

@Component({
  selector: 'app-avatar',
  standalone: true,
  template: `<span class="av" [style.width.px]="size()" [style.height.px]="size()" [style.fontSize.px]="size() * .4" [style.background]="tone()">{{ text() }}</span>`,
  styles: [`.av { display: inline-grid; place-items: center; border-radius: 50%; color: #fff; font-weight: 600; flex: none; letter-spacing: .02em; }`]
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
