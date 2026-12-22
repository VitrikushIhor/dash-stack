import { DOCUMENT } from '@angular/common'
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core'
import { FormField, disabled, form } from '@angular/forms/signals'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCircleAlert, lucideTrash2, lucideTriangleAlert } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmCardImports } from '@spartan-ng/helm/card'
import { HlmFieldImports } from '@spartan-ng/helm/field'
import { HlmInput } from '@spartan-ng/helm/input'
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group'
import { ConfirmDialog, PageHeader, ReasonField } from '../../../shared/ui'
import {
  reasonRules,
  validateEntityId,
  validateReason,
  validateTypedConfirmation,
} from '../../../shared/util'
import { PurgeContentStore } from '../data'
import {
  PURGE_COPY,
  PURGE_KINDS,
  PURGE_KIND_LABELS,
  PURGE_TYPED_CONFIRMATION,
  parsePurgeKind,
} from '../model'
import { PurgeContentAlert, PurgeContentReceipt } from '../ui'
import {
  PurgeForm,
  PurgeTarget,
  DIALOG_SELECTOR,
  ACTION_SELECTOR,
  CANCEL_SELECTOR,
  TARGET_ID_INPUT_ID,
  TYPED_CONFIRMATION_INPUT_ID,
  KIND_LABEL_ID,
  DANGER_ZONE_TITLE_ID,
  RESOLVE_CASE_PATH,
} from './purge-content.model'

/**
 * Permanently delete a test or topic (`/deletion`, logic map §8.2, m15, m16). `?kind=` and
 * `?targetId=` (from "Permanently delete" on a review page) pre-fill the danger zone; nothing is
 * sent until the user submits. "Delete permanently" stays disabled until the reason is valid and
 * DELETE is typed; it validates the target ID and opens the Alert Dialog. Confirming sends
 * `purgeLearningContent` through `PurgeContentStore` with the confirmation constant and the
 * idempotency key of the submitted values. A success replaces the danger zone with the receipt.
 */
@Component({
  selector: 'am-purge-content',
  imports: [
    FormField,
    NgIcon,
    HlmButton,
    HlmCardImports,
    HlmFieldImports,
    HlmInput,
    HlmToggleGroupImports,
    ConfirmDialog,
    PageHeader,
    ReasonField,
    PurgeContentAlert,
    PurgeContentReceipt,
  ],
  providers: [
    PurgeContentStore,
    provideIcons({ lucideCircleAlert, lucideTrash2, lucideTriangleAlert }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex max-w-[63.5rem] flex-col gap-5' },
  templateUrl: './purge-content.html',
})
export class PurgeContent {
  protected readonly store = inject(PurgeContentStore)

  /** `?kind=`, bound by `withComponentInputBinding`; `test` or `topic`, otherwise Test. */
  readonly kind = input<string>()
  /** `?targetId=`, bound by `withComponentInputBinding`; pre-fills the Target ID field. */
  readonly targetId = input<string>()

  protected readonly copy = PURGE_COPY
  protected readonly kinds = PURGE_KINDS
  protected readonly kindLabels = PURGE_KIND_LABELS
  protected readonly typedConfirmation = PURGE_TYPED_CONFIRMATION
  protected readonly resolveCasePath = RESOLVE_CASE_PATH
  protected readonly targetIdInputId = TARGET_ID_INPUT_ID
  protected readonly typedConfirmationInputId = TYPED_CONFIRMATION_INPUT_ID
  protected readonly kindLabelId = KIND_LABEL_ID
  protected readonly dangerZoneTitleId = DANGER_ZONE_TITLE_ID

  private readonly target = computed((): PurgeTarget => ({
    kind: parsePurgeKind(this.kind()),
    targetId: this.targetId() ?? '',
  }))
  protected readonly formModel = linkedSignal<PurgeTarget, PurgeForm>({
    source: this.target,
    computation: (target, previous) => ({
      ...target,
      reason: previous?.value.reason ?? '',
      typedConfirmation: previous?.value.typedConfirmation ?? '',
    }),
  })
  protected readonly purgeForm = form(this.formModel, (path) => {
    validateEntityId(path.targetId)
    validateReason(path.reason)
    validateTypedConfirmation(path.typedConfirmation, PURGE_TYPED_CONFIRMATION)
    disabled(path, () => this.store.isPending())
  })

  protected readonly dialogOpen = signal(false)
  protected readonly isShown = computed(() => this.dialogOpen() && this.store.receipt() === null)
  protected readonly isFinal = computed(() => {
    const state = this.store.errorState()
    return state !== null && state !== 'network'
  })
  protected readonly dangerText = computed(() => PURGE_COPY.dangerText(this.formModel().kind))
  protected readonly dialogTitle = computed(() => PURGE_COPY.dialogTitle(this.formModel().kind))
  protected readonly submittedTargetId = computed(() => this.formModel().targetId.trim())
  /** The card's gate (m15): a valid reason and DELETE typed exactly. */
  protected readonly canSubmit = computed(
    () =>
      !this.store.isPending() &&
      this.purgeForm.reason().valid() &&
      this.purgeForm.typedConfirmation().valid()
  )
  protected readonly showTargetIdError = computed(() => {
    const state = this.purgeForm.targetId()
    return state.touched() && state.invalid()
  })
  protected readonly targetIdError = computed(
    () => this.purgeForm.targetId().errors()[0]?.message ?? ''
  )

  private readonly receiptCard = viewChild('receiptCard', { read: ElementRef<HTMLElement> })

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
    afterRenderEffect(() => {
      this.receiptCard()?.nativeElement.focus()
    })
  }

  protected submit(event: SubmitEvent): void {
    event.preventDefault()
    if (!this.canSubmit()) return
    this.purgeForm().markAsTouched()
    if (this.purgeForm.targetId().invalid()) {
      this.purgeForm.targetId().focusBoundControl()
      return
    }
    this.dialogOpen.set(true)
  }

  protected onOpenChange(open: boolean): void {
    this.dialogOpen.set(open)
    if (!open) this.store.dismissError()
  }

  protected confirm(): void {
    if (this.purgeForm().invalid()) return
    const { kind, targetId, reason } = this.formModel()
    this.store.purge({ kind, targetId: targetId.trim(), reason: reasonRules.normalize(reason) })
  }
}
