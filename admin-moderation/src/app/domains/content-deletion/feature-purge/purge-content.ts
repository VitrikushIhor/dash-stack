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
  type PurgeKind,
} from '../model'
import { PurgeContentAlert, PurgeContentReceipt } from '../ui'

type PurgeForm = { kind: PurgeKind; targetId: string; reason: string; typedConfirmation: string }
type PurgeTarget = { kind: PurgeKind; targetId: string }

const DIALOG_SELECTOR = '[role=alertdialog]'
const ACTION_SELECTOR = '[data-slot=alert-dialog-action]'
const CANCEL_SELECTOR = '[data-slot=alert-dialog-cancel]'
const TARGET_ID_INPUT_ID = 'am-purge-target-id'
const TYPED_CONFIRMATION_INPUT_ID = 'am-purge-typed-confirmation'
const KIND_LABEL_ID = 'am-purge-kind'
const DANGER_ZONE_TITLE_ID = 'am-purge-danger-zone'
const RESOLVE_CASE_PATH = '/cases/resolve'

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
  template: `
    <am-page-header
      [eyebrow]="copy.eyebrow"
      [title]="copy.title"
      [description]="copy.description"
    />

    @if (store.receipt(); as receipt) {
      <am-purge-content-receipt
        #receiptCard
        tabindex="-1"
        class="max-w-[42rem] outline-none"
        [receipt]="receipt"
      />
    } @else {
      <section hlmCard class="ring-destructive" [attr.aria-labelledby]="dangerZoneTitleId">
        <div hlmCardContent class="flex flex-col gap-4">
          <div class="flex items-center gap-2.5">
            <ng-icon
              name="lucideTriangleAlert"
              class="text-destructive shrink-0 text-xl"
              aria-hidden="true"
            />
            <h2 class="text-destructive text-[1.0625rem] font-semibold" [id]="dangerZoneTitleId">
              {{ copy.dangerZone }}
            </h2>
          </div>
          <p class="text-sm">{{ dangerText() }}</p>

          <form novalidate class="flex flex-col gap-4" (submit)="submit($event)">
            <div class="flex flex-col items-start gap-1.5">
              <span hlmFieldLabel [id]="kindLabelId">{{ copy.targetLabel }}</span>
              <hlm-toggle-group
                type="single"
                role="group"
                class="bg-muted rounded-lg p-0.5"
                [attr.aria-labelledby]="kindLabelId"
                [nullable]="false"
                [formField]="purgeForm.kind"
              >
                @for (kind of kinds; track kind) {
                  <button
                    hlmToggleGroupItem
                    class="data-[state=on]:bg-background h-8 rounded-md px-3 data-[state=on]:shadow-sm"
                    [value]="kind"
                  >
                    {{ kindLabels[kind] }}
                  </button>
                }
              </hlm-toggle-group>
            </div>

            <hlm-field class="gap-1.5 data-[matches-spartan-invalid=true]:text-foreground">
              <label hlmFieldLabel [for]="targetIdInputId">{{ copy.targetIdLabel }}</label>
              <input
                hlmInput
                type="text"
                autocomplete="off"
                spellcheck="false"
                class="font-mono"
                [id]="targetIdInputId"
                [placeholder]="copy.targetIdPlaceholder"
                [formField]="purgeForm.targetId"
              />
              @if (!showTargetIdError()) {
                <p hlmFieldDescription class="text-[0.8125rem] leading-[1.125rem]">
                  {{ copy.targetIdHint }}
                </p>
              }
              <hlm-field-error
                class="flex items-center gap-1.5 text-[0.8125rem]"
                [forceShow]="showTargetIdError()"
              >
                <ng-icon name="lucideCircleAlert" class="shrink-0 text-sm" aria-hidden="true" />
                {{ targetIdError() }}
              </hlm-field-error>
            </hlm-field>

            <am-reason-field [field]="purgeForm.reason" [hint]="copy.reasonHint" />

            <hlm-field class="gap-1.5 data-[matches-spartan-invalid=true]:text-foreground">
              <label hlmFieldLabel [for]="typedConfirmationInputId">
                {{ copy.typedConfirmationLabel }}
              </label>
              <input
                hlmInput
                type="text"
                autocomplete="off"
                autocapitalize="characters"
                spellcheck="false"
                class="w-full max-w-[16.25rem] font-mono"
                [id]="typedConfirmationInputId"
                [placeholder]="typedConfirmation"
                [formField]="purgeForm.typedConfirmation"
              />
            </hlm-field>

            <button
              hlmBtn
              type="submit"
              variant="destructive"
              class="self-start"
              [disabled]="!canSubmit()"
            >
              <ng-icon name="lucideTrash2" aria-hidden="true" />
              {{ copy.submit }}
            </button>
          </form>
        </div>
      </section>
    }

    <am-confirm-dialog
      variant="destructive"
      [open]="isShown()"
      [title]="dialogTitle()"
      [description]="isFinal() ? undefined : dangerText()"
      [confirmLabel]="isFinal() ? undefined : copy.confirm"
      [submittingLabel]="copy.submitting"
      [cancelLabel]="isFinal() ? copy.close : copy.cancel"
      [submitting]="store.isPending()"
      (openChange)="onOpenChange($event)"
      (confirmed)="confirm()"
    >
      @if (store.errorState(); as state) {
        <am-purge-content-alert
          amConfirmDialogAlert
          [state]="state"
          [resolveCasePath]="store.canResolve() ? resolveCasePath : null"
          (retry)="store.retry()"
        />
      }
      <p class="text-muted-foreground min-w-0 text-[0.8125rem] break-all">
        {{ kindLabels[formModel().kind] }}
        <code class="text-foreground font-mono text-xs">{{ submittedTargetId() }}</code>
      </p>
      <ng-icon amConfirmDialogIcon name="lucideTrash2" aria-hidden="true" />
    </am-confirm-dialog>
  `,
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
