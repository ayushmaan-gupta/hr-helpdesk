import { Component, ElementRef, HostListener, OnDestroy, ViewChild, effect, inject, input, output, signal } from '@angular/core';
import { AuthService } from '../core/auth.service';

export type EnhanceTone = 'formal' | 'detailed' | 'concise' | 'empathetic';
export type EnhanceRole = 'employee' | 'assignee';

export interface EnhanceTicketContext {
  referenceId: string;
  title: string;
  status: string;
  lastMessage?: string;
}

interface EnhanceResponse { enhancedText: string; tone: EnhanceTone; cached: boolean; }

@Component({
  selector: 'app-ai-enhance-toolbar',
  standalone: true,
  template: `
    @if (loading() || preview()) {
      <section class="preview" aria-live="polite" [attr.aria-busy]="loading()">
        <div class="preview-head">
          <strong>{{ loading() ? 'Polishing...' : 'Enhanced preview' }}</strong>
          @if (!loading()) { <span class="tone-label">{{ toneLabel() }}</span> }
        </div>
        @if (loading()) {
          <div class="shimmer" aria-hidden="true"></div>
          <p class="muted small">Your original draft is safe while we work.</p>
          <div class="preview-actions"><button type="button" (click)="discard()" aria-label="Cancel enhancement">Discard</button></div>
        } @else {
          <p class="preview-text">{{ preview() }}</p>
          <div class="preview-actions">
            <button type="button" class="use" (click)="useText()" aria-label="Use enhanced text">Use this</button>
            <button type="button" (click)="tryAgain()" aria-label="Try another rewrite">Try again</button>
            <button type="button" (click)="discard()" aria-label="Discard enhanced preview">Discard</button>
          </div>
        }
      </section>
    }

    @if (failed()) {
      <div class="notice" role="alert">
        <span>Couldn't enhance right now — your draft is safe.</span>
        <button type="button" (click)="retry()" aria-label="Retry enhancement">Retry</button>
      </div>
    }

    <div class="enhance-control">
      <span class="trigger-wrap" [attr.title]="tooShort ? 'Type a few words first' : null">
        <button #trigger type="button" class="trigger" [disabled]="tooShort" [attr.aria-expanded]="menuOpen()"
          aria-haspopup="menu" aria-controls="enhance-tone-menu" aria-label="Enhance draft with AI" (click)="toggleMenu()">
          <span aria-hidden="true">✨</span> Enhance
        </button>
      </span>
      @if (menuOpen()) {
        <div id="enhance-tone-menu" class="tone-menu" role="menu" aria-label="Choose a writing tone">
          @for (tone of availableTones; track tone) {
            <button #toneOption type="button" role="menuitem" (click)="enhance(tone)"
              [attr.aria-label]="'Enhance with ' + tone">{{ label(tone) }}</button>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: contents; }
    .enhance-control { position: relative; }
    .trigger-wrap { display: inline-flex; }
    .trigger { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 11px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--brand-d); font-size: .82rem; font-weight: 650; white-space: nowrap; transition: background .18s ease-out, border-color .18s ease-out, transform .18s ease-out; }
    .trigger:hover:not(:disabled) { background: var(--brand-soft); border-color: var(--brand); }
    .trigger:disabled { opacity: .55; cursor: not-allowed; }
    .tone-menu { position: absolute; z-index: 5; right: 0; bottom: calc(100% + 8px); min-width: 150px; padding: 5px; border: 1px solid var(--line); border-radius: 11px; background: var(--surface); box-shadow: var(--shadow-hover); animation: reveal .16s ease-out; }
    .tone-menu button { display: block; width: 100%; padding: 8px 10px; text-align: left; border: 0; border-radius: 7px; color: var(--text); background: transparent; font-size: .86rem; }
    .tone-menu button:hover, .tone-menu button:focus-visible { background: var(--brand-soft); color: var(--brand-d); }
    .preview { position: absolute; z-index: 4; right: 0; bottom: calc(100% + 8px); width: min(440px, calc(100vw - 52px)); padding: 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--ai-surface); box-shadow: var(--shadow-hover); animation: reveal .18s ease-out; }
    .preview-head { display: flex; align-items: center; gap: 8px; color: var(--ink); font-size: .85rem; }
    .tone-label { color: var(--muted); font-size: .75rem; font-weight: 500; }
    .preview-text { max-height: 180px; overflow: auto; margin: 8px 0 10px; color: var(--text); font-size: .88rem; white-space: pre-wrap; overflow-wrap: anywhere; }
    .preview-actions { display: flex; gap: 7px; justify-content: flex-end; }
    .preview-actions button, .notice button { border: 1px solid var(--line); border-radius: 7px; padding: 5px 9px; background: var(--surface); color: var(--ink); font-size: .78rem; font-weight: 600; }
    .preview-actions button:hover, .notice button:hover { background: var(--brand-soft); border-color: var(--brand); }
    .preview-actions .use { background: var(--brand); border-color: var(--brand); color: var(--brand-on); }
    .preview-actions .use:hover { background: var(--brand-d); }
    .shimmer { height: 5px; overflow: hidden; margin: 10px 0 7px; border-radius: 99px; background: var(--skeleton-base); }
    .shimmer::after { display: block; width: 45%; height: 100%; content: ''; border-radius: inherit; background: linear-gradient(90deg, var(--skeleton-base), var(--skeleton-highlight), var(--skeleton-base)); background-size: 200% 100%; animation: shimmer 1s ease-in-out infinite; }
    .preview .muted { font-size: .77rem; }
    .notice { position: absolute; z-index: 4; right: 0; bottom: calc(100% + 8px); display: flex; align-items: center; gap: 10px; width: max-content; max-width: min(430px, calc(100vw - 52px)); padding: 9px 10px; border: 1px solid var(--coral-border); border-radius: 10px; background: var(--coral-soft); color: var(--coral-text); font-size: .78rem; box-shadow: var(--shadow-soft); animation: reveal .16s ease-out; }
    .notice button { flex: none; border-color: var(--coral-border); color: var(--coral-text); }
    @keyframes reveal { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
    @keyframes shimmer { to { background-position: -200% 0; } }
  `]
})
export class AiEnhanceToolbarComponent implements OnDestroy {
  draft = input.required<string>();
  role = input.required<EnhanceRole>();
  ticketContext = input.required<EnhanceTicketContext>();
  useEnhancedText = output<string>();

  private auth = inject(AuthService);
  private controller?: AbortController;
  private pendingDraft?: string;
  private previousDraft?: string;
  @ViewChild('trigger') trigger?: ElementRef<HTMLButtonElement>;
  @ViewChild('toneOption') firstTone?: ElementRef<HTMLButtonElement>;

  menuOpen = signal(false);
  loading = signal(false);
  preview = signal('');
  failed = signal(false);
  selectedTone = signal<EnhanceTone>('formal');
  get availableTones(): EnhanceTone[] {
    return this.role() === 'assignee'
      ? ['formal', 'detailed', 'concise', 'empathetic']
      : ['formal', 'detailed', 'concise'];
  }

  get tooShort() { return this.draft().trim().length < 8; }
  toneLabel() { return this.label(this.selectedTone()); }
  label(tone: EnhanceTone) { return tone[0].toUpperCase() + tone.slice(1); }

  constructor() {
    effect(() => {
      const currentDraft = this.draft();
      if (this.previousDraft !== undefined && currentDraft !== this.previousDraft) {
        this.controller?.abort();
        this.controller = undefined;
        this.pendingDraft = undefined;
        this.loading.set(false);
        this.preview.set('');
        this.failed.set(false);
      }
      this.previousDraft = currentDraft;
    });
  }

  toggleMenu() {
    if (this.tooShort) return;
    this.menuOpen.update(open => !open);
    if (this.menuOpen()) queueMicrotask(() => this.firstTone?.nativeElement.focus());
  }

  enhance(tone: EnhanceTone, skipCache = false) {
    this.controller?.abort();
    const controller = new AbortController();
    this.controller = controller;
    this.pendingDraft = this.draft();
    this.selectedTone.set(tone);
    this.menuOpen.set(false);
    this.preview.set('');
    this.failed.set(false);
    this.loading.set(true);
    this.trigger?.nativeElement.focus();

    void fetch(`/api/messages/enhance${skipCache ? '?skipCache=true' : ''}`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.auth.token() ?? ''}`
      },
      body: JSON.stringify({ draft: this.pendingDraft, role: this.role(), tone, ticketContext: this.ticketContext() })
    }).then(async response => {
      if (!response.ok) throw new Error(`Enhancement failed with ${response.status}`);
      return await response.json() as EnhanceResponse;
    }).then(result => {
      if (this.controller !== controller) return;
      const currentDraft = this.draft() === this.pendingDraft;
      this.controller = undefined;
      this.pendingDraft = undefined;
      if (!currentDraft) return;
      this.preview.set(result.enhancedText);
      this.loading.set(false);
    }).catch(() => {
      if (controller.signal.aborted || this.controller !== controller) return;
      const currentDraft = this.draft() === this.pendingDraft;
      this.controller = undefined;
      this.pendingDraft = undefined;
      this.loading.set(false);
      if (currentDraft) this.failed.set(true);
    });
  }

  tryAgain() { this.enhance(this.selectedTone(), true); }
  retry() { this.enhance(this.selectedTone()); }

  useText() {
    const text = this.preview();
    if (!text) return;
    this.useEnhancedText.emit(text);
    this.preview.set('');
    this.failed.set(false);
  }

  discard() {
    this.controller?.abort();
    this.controller = undefined;
    this.pendingDraft = undefined;
    this.loading.set(false);
    this.preview.set('');
    this.failed.set(false);
    this.menuOpen.set(false);
    this.trigger?.nativeElement.focus();
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event) {
    if (this.menuOpen() || this.preview() || this.loading() || this.failed()) {
      event.preventDefault();
      if (this.menuOpen()) {
        this.menuOpen.set(false);
        this.trigger?.nativeElement.focus();
      } else {
        this.discard();
      }
    }
  }

  ngOnDestroy() { this.controller?.abort(); }
}
