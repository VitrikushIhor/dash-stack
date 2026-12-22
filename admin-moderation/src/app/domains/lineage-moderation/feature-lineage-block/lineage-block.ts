import { NgTemplateOutlet } from '@angular/common'
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core'
import { form } from '@angular/forms/signals'
import { RouterLink } from '@angular/router'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideArrowLeft, lucideBan, lucideEye, lucideRotateCw } from '@ng-icons/lucide'
import { HlmAlertImports } from '@spartan-ng/helm/alert'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmCard } from '@spartan-ng/helm/card'
import { HlmSkeleton } from '@spartan-ng/helm/skeleton'
import { toast } from '@spartan-ng/brain/sonner'
import {
  PageHeader,
  ReasonField,
  StatePanel,
  TableSkeleton,
  VirtualTable,
} from '../../../shared/ui'
import { validateReason } from '../../../shared/util'
import { BlockLineageStore, LineageBlockStore } from '../data'
import {
  BLOCK_LINEAGE_COPY,
  LINEAGE_BLOCK_COPY,
  LINEAGE_STATE_COPY,
  type LineageEntry,
} from '../model'
import {
  LINEAGE_COLUMNS,
  LINEAGE_COLUMN_WIDTHS,
  LineageBlockReceipt,
  LineageBlockedAlert,
  LineageChangedAlert,
  LineageEmptyPage,
  LineageSummary,
} from '../ui'
import { BlockLineageDialog } from './block-lineage-dialog'
import {
  RESOLVE_CASE_PATH,
  ROW_HEIGHT,
  VISIBLE_ROWS,
  SKELETON_COLUMN_WIDTHS,
} from './lineage-block.model'

/**
 * Lineage block preview (`/tests/:testId/lineage`, logic map §6, m08, m09). Opening the page sends
 * one preview request for the first page; more pages load only on "Load more", Refresh or Retry.
 *
 * AM4-F2 attaches the block dialog here: "Block lineage…" calls `requestBlock()`, which sets
 * `blockDialogOpen` when the block is allowed. The dialog binds `[(open)]="blockDialogOpen"`,
 * reads `store.blockTarget()` (anchor, N, `expectedScopeRevision`) and its "Refresh preview"
 * calls `store.refresh()`.
 */
@Component({
  selector: 'am-lineage-block',
  imports: [
    NgIcon,
    NgTemplateOutlet,
    RouterLink,
    HlmAlertImports,
    HlmButton,
    HlmCard,
    HlmSkeleton,
    PageHeader,
    ReasonField,
    StatePanel,
    TableSkeleton,
    VirtualTable,
    LineageBlockReceipt,
    LineageBlockedAlert,
    LineageChangedAlert,
    LineageEmptyPage,
    LineageSummary,
    BlockLineageDialog,
  ],
  providers: [
    LineageBlockStore,
    BlockLineageStore,
    provideIcons({ lucideArrowLeft, lucideBan, lucideEye, lucideRotateCw }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex max-w-[63.5rem] flex-col gap-5' },
  templateUrl: './lineage-block.html',
})
export class LineageBlock {
  protected readonly store = inject(LineageBlockStore)
  protected readonly blockStore = inject(BlockLineageStore)

  /** `:testId`, bound by `withComponentInputBinding`. */
  readonly testId = input.required<string>()

  protected readonly copy = LINEAGE_BLOCK_COPY
  protected readonly blockCopy = BLOCK_LINEAGE_COPY
  protected readonly states = LINEAGE_STATE_COPY
  protected readonly columns = LINEAGE_COLUMNS
  protected readonly columnWidths = LINEAGE_COLUMN_WIDTHS
  protected readonly skeletonColumnWidths = SKELETON_COLUMN_WIDTHS
  protected readonly rowHeight = ROW_HEIGHT
  protected readonly resolveCasePath = RESOLVE_CASE_PATH

  protected readonly testReviewLink = computed(() => ['/tests', this.testId()])
  protected readonly viewportHeight = computed(
    () => Math.min(this.store.itemCount(), VISIBLE_ROWS) * ROW_HEIGHT
  )

  /** Bound by AM4-F2's block dialog (`[(open)]`). */
  readonly blockDialogOpen = signal(false)

  private readonly reasonModel = signal({ reason: '' })
  protected readonly reasonForm = form(this.reasonModel, (path) => validateReason(path.reason))

  private readonly receiptCard = viewChild('receiptCard', { read: ElementRef<HTMLElement> })

  constructor() {
    this.store.open(this.testId)

    // A block replaces the preview with its receipt (m12): no preview request is sent, so the
    // blocked state is not re-read through another audited preview.
    effect(() => {
      const receipt = this.blockStore.receipt()
      if (receipt === null) return
      untracked(() => {
        this.blockDialogOpen.set(false)
        toast.success(BLOCK_LINEAGE_COPY.toastTitle, {
          description: BLOCK_LINEAGE_COPY.toastDetail(receipt.affectedTestCount),
        })
      })
    })
    afterRenderEffect(() => {
      this.receiptCard()?.nativeElement.focus()
    })
  }

  protected rowId(entry: LineageEntry): string {
    return entry.testId
  }

  protected requestBlock(): void {
    if (this.store.isBlockDisabled()) return
    this.blockDialogOpen.set(true)
  }

  protected submitReason(event: SubmitEvent): void {
    event.preventDefault()
    const field = this.reasonForm.reason
    field().markAsTouched()
    if (field().invalid()) {
      field().focusBoundControl()
      return
    }
    this.store.submitReason(this.reasonModel().reason)
  }
}
