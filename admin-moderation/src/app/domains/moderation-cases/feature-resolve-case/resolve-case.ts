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
import { lucideCircleAlert, lucideCircleCheck } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmCardImports } from '@spartan-ng/helm/card'
import { HlmFieldImports } from '@spartan-ng/helm/field'
import { HlmInput } from '@spartan-ng/helm/input'
import { ConfirmDialog, PageHeader, ReasonField } from '../../../shared/ui'
import { reasonRules, validateEntityId, validateReason } from '../../../shared/util'
import { ResolveCaseStore } from '../data'
import { RESOLVE_CASE_COPY } from '../model'
import { ResolveCaseAlert, ResolveCaseReceipt } from '../ui'
import {
  ResolveCaseForm,
  DIALOG_SELECTOR,
  ACTION_SELECTOR,
  CANCEL_SELECTOR,
  CASE_ID_INPUT_ID,
} from './resolve-case.model'

/**
 * Resolve a moderation case by ID (`/cases/resolve`, logic map §8.1, m13, m14). `?caseId=` (from a
 * block receipt or the audit log) pre-fills the Case ID; nothing is sent until the user submits.
 * "Resolve case…" validates the form and opens the Alert Dialog; confirming sends
 * `resolveLearningModerationCase` through `ResolveCaseStore` with the confirmation constant and the
 * idempotency key of the submitted values. A success replaces the form with the receipt.
 */
@Component({
  selector: 'am-resolve-case',
  imports: [
    FormField,
    NgIcon,
    HlmButton,
    HlmCardImports,
    HlmFieldImports,
    HlmInput,
    ConfirmDialog,
    PageHeader,
    ReasonField,
    ResolveCaseAlert,
    ResolveCaseReceipt,
  ],
  providers: [ResolveCaseStore, provideIcons({ lucideCircleAlert, lucideCircleCheck })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex max-w-[63.5rem] flex-col gap-5' },
  templateUrl: './resolve-case.html',
})
export class ResolveCase {
  protected readonly store = inject(ResolveCaseStore)

  /** `?caseId=`, bound by `withComponentInputBinding`; pre-fills the Case ID field. */
  readonly caseId = input<string>()

  protected readonly copy = RESOLVE_CASE_COPY
  protected readonly caseIdInputId = CASE_ID_INPUT_ID

  private readonly formModel = linkedSignal<string | undefined, ResolveCaseForm>({
    source: this.caseId,
    computation: (caseId, previous) => ({
      caseId: caseId ?? '',
      reason: previous?.value.reason ?? '',
    }),
  })
  protected readonly resolveForm = form(this.formModel, (path) => {
    validateEntityId(path.caseId)
    validateReason(path.reason)
    disabled(path, () => this.store.isPending())
  })

  protected readonly dialogOpen = signal(false)
  protected readonly isShown = computed(() => this.dialogOpen() && this.store.receipt() === null)
  protected readonly isFinal = computed(() => {
    const state = this.store.errorState()
    return state !== null && state !== 'network'
  })
  protected readonly submittedCaseId = computed(() => this.formModel().caseId.trim())
  protected readonly showCaseIdError = computed(() => {
    const state = this.resolveForm.caseId()
    return state.touched() && state.invalid()
  })
  protected readonly caseIdError = computed(
    () => this.resolveForm.caseId().errors()[0]?.message ?? ''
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
    this.resolveForm().markAsTouched()
    if (this.resolveForm.caseId().invalid()) {
      this.resolveForm.caseId().focusBoundControl()
      return
    }
    if (this.resolveForm.reason().invalid()) {
      this.resolveForm.reason().focusBoundControl()
      return
    }
    this.dialogOpen.set(true)
  }

  protected onOpenChange(open: boolean): void {
    this.dialogOpen.set(open)
    if (!open) this.store.dismissError()
  }

  protected confirm(): void {
    if (this.resolveForm().invalid()) return
    const { caseId, reason } = this.formModel()
    this.store.resolve({ caseId: caseId.trim(), reason: reasonRules.normalize(reason) })
  }
}
