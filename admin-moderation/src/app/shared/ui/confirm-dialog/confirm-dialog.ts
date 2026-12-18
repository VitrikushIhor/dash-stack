import { DOCUMENT } from '@angular/common'
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideLoaderCircle } from '@ng-icons/lucide'
import { HlmAlertDialogImports } from '@spartan-ng/helm/alert-dialog'

export type ConfirmDialogVariant = 'default' | 'destructive'

const CANCEL_SELECTOR = '[data-slot=alert-dialog-cancel]'

/**
 * Alert Dialog for every changing action (§9): Cancel first with initial focus, the confirm button
 * last. While `submitting`, the confirm button is `aria-busy` and inert, Cancel is disabled and
 * Escape does nothing, so the dialog cannot be left mid-request.
 *
 * Slots: `[amConfirmDialogAlert]` (error or warning above the description), default content (form
 * fields between the description and the buttons), `[amConfirmDialogIcon]` (icon in the confirm
 * button, hidden while submitting).
 */
@Component({
  selector: 'am-confirm-dialog',
  imports: [NgIcon, HlmAlertDialogImports],
  providers: [provideIcons({ lucideLoaderCircle })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <hlm-alert-dialog
      [state]="open() ? 'open' : 'closed'"
      [autoFocus]="cancelSelector"
      (closed)="open.set(false)"
    >
      <hlm-alert-dialog-content *hlmAlertDialogPortal="let ctx" class="gap-4 sm:max-w-[540px]">
        <hlm-alert-dialog-header>
          <h2 hlmAlertDialogTitle class="font-semibold">{{ title() }}</h2>
        </hlm-alert-dialog-header>
        <ng-content select="[amConfirmDialogAlert]" />
        @if (description()) {
          <p hlmAlertDialogDescription class="text-foreground text-pretty">{{ description() }}</p>
        }
        <ng-content />
        <hlm-alert-dialog-footer>
          <button hlmAlertDialogCancel [disabled]="submitting()">{{ cancelLabel() }}</button>
          @if (confirmLabel()) {
            <button
              hlmAlertDialogAction
              class="disabled:pointer-events-none disabled:opacity-50"
              [variant]="variant()"
              [disabled]="confirmDisabled() && !submitting()"
              [attr.aria-busy]="submitting() || null"
              [attr.aria-disabled]="submitting() || null"
              (click)="confirm()"
            >
              @if (submitting()) {
                <ng-icon
                  name="lucideLoaderCircle"
                  class="motion-safe:animate-spin"
                  aria-hidden="true"
                />
              }
              <span class="contents" [hidden]="submitting()">
                <ng-content select="[amConfirmDialogIcon]" />
              </span>
              {{ buttonLabel() }}
            </button>
          }
        </hlm-alert-dialog-footer>
      </hlm-alert-dialog-content>
    </hlm-alert-dialog>
  `,
})
export class ConfirmDialog {
  readonly open = model(false)
  readonly title = input.required<string>()
  readonly description = input<string>()
  /** Leave empty for a dialog that can only be closed, e.g. after a role error. */
  readonly confirmLabel = input<string>()
  readonly submittingLabel = input<string>()
  readonly cancelLabel = input('Cancel')
  readonly variant = input<ConfirmDialogVariant>('default')
  readonly confirmDisabled = input(false)
  readonly submitting = input(false)

  readonly confirmed = output<void>()

  protected readonly cancelSelector = CANCEL_SELECTOR

  protected readonly buttonLabel = computed(() =>
    this.submitting() ? (this.submittingLabel() ?? this.confirmLabel()) : this.confirmLabel()
  )

  protected confirm(): void {
    if (this.submitting() || this.confirmDisabled()) return
    this.confirmed.emit()
  }

  constructor() {
    // The overlay skips an Escape whose default is prevented; capture runs before its listener.
    const document = inject(DOCUMENT)
    const guardEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && this.open() && this.submitting()) event.preventDefault()
    }
    document.addEventListener('keydown', guardEscape, { capture: true })
    inject(DestroyRef).onDestroy(() =>
      document.removeEventListener('keydown', guardEscape, { capture: true })
    )
  }
}
