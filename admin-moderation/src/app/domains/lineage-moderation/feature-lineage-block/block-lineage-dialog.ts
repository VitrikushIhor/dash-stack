import { DOCUMENT } from '@angular/common'
import {
  ChangeDetectionStrategy,
  Component,
  afterRenderEffect,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core'
import { FormField, disabled, form } from '@angular/forms/signals'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideBan } from '@ng-icons/lucide'
import { HlmCheckboxImports } from '@spartan-ng/helm/checkbox'
import { HlmFieldImports } from '@spartan-ng/helm/field'
import { ConfirmDialog, ReasonField } from '../../../shared/ui'
import { reasonRules, validateAcknowledge, validateReason } from '../../../shared/util'
import { BlockLineageStore, type LineageBlockTarget } from '../data'
import { BLOCK_LINEAGE_COPY, type BlockLineageErrorState } from '../model'
import { BlockLineageAlert } from '../ui'

type BlockLineageForm = { reason: string; acknowledge: boolean }

/** Failed states with nothing left to submit: the dialog shows the error and "Close" only. */
const DIALOG_SELECTOR = '[role=alertdialog]'
const ACTION_SELECTOR = '[data-slot=alert-dialog-action]'
const CANCEL_SELECTOR = '[data-slot=alert-dialog-cancel]'

const FINAL_ERROR_STATES: ReadonlySet<BlockLineageErrorState> = new Set([
  'already-blocked',
  'role-required',
  'not-found',
])

let nextAcknowledgeId = 0

/**
 * Block lineage dialog (logic map §7, m10, m11). Reason and "I understand this blocks N tests" sit
 * inside the Alert Dialog; "Block lineage" stays disabled until both are valid. Confirming sends
 * `blockLearningTestLineage` through `BlockLineageStore` with the preview's `expectedScopeRevision`,
 * the confirmation constant and the idempotency key of the submitted values.
 *
 * The form outlives the dialog: Cancel and reopen keep the reason (and so the key). "Refresh
 * preview" keeps the reason, clears the acknowledgement (N may change) and closes the dialog so the
 * page can load the preview again. A success closes the dialog; the page shows the receipt.
 */
@Component({
  selector: 'am-block-lineage-dialog',
  imports: [
    FormField,
    NgIcon,
    HlmCheckboxImports,
    HlmFieldImports,
    ConfirmDialog,
    ReasonField,
    BlockLineageAlert,
  ],
  providers: [provideIcons({ lucideBan })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <am-confirm-dialog
      variant="destructive"
      [open]="isShown()"
      [title]="copy.dialogTitle"
      [description]="isFinal() ? undefined : copy.impact(totalTestCount())"
      [confirmLabel]="isFinal() ? undefined : copy.confirm"
      [submittingLabel]="copy.submitting"
      [cancelLabel]="isFinal() ? copy.close : copy.cancel"
      [confirmDisabled]="isConfirmDisabled()"
      [submitting]="store.isPending()"
      (openChange)="onOpenChange($event)"
      (confirmed)="confirm()"
    >
      @if (store.errorState(); as state) {
        <am-block-lineage-alert
          amConfirmDialogAlert
          [state]="state"
          [resolveCasePath]="resolveCasePath()"
          (retry)="store.retry()"
          (refresh)="onRefreshPreview()"
        />
      }
      @if (!isFinal()) {
        <am-reason-field [field]="blockForm.reason" [hint]="copy.reasonHint" />
        <hlm-field orientation="horizontal" class="items-center gap-3">
          <hlm-checkbox [inputId]="acknowledgeId" [formField]="blockForm.acknowledge" />
          <label hlmFieldLabel class="font-normal" [for]="acknowledgeId">
            {{ copy.acknowledge(totalTestCount()) }}
          </label>
        </hlm-field>
      }
      <ng-icon amConfirmDialogIcon name="lucideBan" aria-hidden="true" />
    </am-confirm-dialog>
  `,
})
export class BlockLineageDialog {
  protected readonly store = inject(BlockLineageStore)

  readonly open = model(false)
  /** `LineageBlockStore.blockTarget()`: anchor, N and the revision sent as `expectedScopeRevision`. */
  readonly target = input.required<LineageBlockTarget | null>()
  /** `LineageBlockStore.isBlockDisabled()`: already blocked, changed scope or no first page. */
  readonly blockDisabled = input(false)
  /** Router path of "Resolve a case…", or `null` when the role cannot resolve cases. */
  readonly resolveCasePath = input<string | null>(null)

  /** "Refresh preview": the page reloads the preview from its first page. */
  readonly refreshPreview = output()

  protected readonly copy = BLOCK_LINEAGE_COPY
  protected readonly acknowledgeId = `am-block-acknowledge-${nextAcknowledgeId++}`

  private readonly formModel = signal<BlockLineageForm>({ reason: '', acknowledge: false })
  protected readonly blockForm = form(this.formModel, (path) => {
    validateReason(path.reason)
    validateAcknowledge(path.acknowledge)
    disabled(path, () => this.store.isPending())
  })

  protected readonly totalTestCount = computed(() => this.target()?.totalTestCount ?? 0)
  protected readonly isShown = computed(() => this.open() && this.store.receipt() === null)
  protected readonly isFinal = computed(() => {
    const state = this.store.errorState()
    return state !== null && FINAL_ERROR_STATES.has(state)
  })
  protected readonly isConfirmDisabled = computed(
    () => this.target() === null || this.blockDisabled() || this.blockForm().invalid()
  )

  constructor() {
    // Retry and the final states remove the focused button; keep focus inside the dialog, on the
    // confirm button (busy or ready) or on Close when nothing is left to submit.
    const document = inject(DOCUMENT)
    afterRenderEffect(() => {
      if (!this.isShown() || this.store.status() === 'idle') return
      const dialog = document.querySelector<HTMLElement>(DIALOG_SELECTOR)
      if (dialog === null || dialog.contains(document.activeElement)) return
      const target =
        dialog.querySelector<HTMLElement>(ACTION_SELECTOR) ??
        dialog.querySelector<HTMLElement>(CANCEL_SELECTOR)
      target?.focus()
    })
  }

  protected onOpenChange(open: boolean): void {
    this.open.set(open)
    if (!open) this.store.dismissError()
  }

  protected confirm(): void {
    const target = this.target()
    if (target === null || this.isConfirmDisabled()) return
    this.store.block({
      testId: target.testId,
      expectedScopeRevision: target.expectedScopeRevision,
      reason: reasonRules.normalize(this.formModel().reason),
    })
  }

  protected onRefreshPreview(): void {
    this.formModel.update((value) => ({ ...value, acknowledge: false }))
    this.onOpenChange(false)
    this.refreshPreview.emit()
  }
}
