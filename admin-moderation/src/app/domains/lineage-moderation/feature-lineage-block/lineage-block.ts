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

/** Moderation cases is another domain: reached by its route only (ARCHITECTURE.md §3). */
const RESOLVE_CASE_PATH = '/cases/resolve'
const ROW_HEIGHT = 48
const VISIBLE_ROWS = 10
const SKELETON_COLUMN_WIDTHS: readonly string[] = ['2.6fr', '1.3fr', '1.3fr', '0.9fr', '0.9fr']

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
  template: `
    @if (blockStore.receipt(); as receipt) {
      <am-page-header [eyebrow]="copy.eyebrow" [title]="blockCopy.receiptPageTitle" />
      <am-lineage-block-receipt
        #receiptCard
        tabindex="-1"
        class="outline-none"
        [receipt]="receipt"
        [testReviewLink]="testReviewLink()"
        [resolveCasePath]="store.canResolve() ? resolveCasePath : null"
      />
    } @else {
      <am-page-header
        [eyebrow]="copy.eyebrow"
        [title]="copy.title"
        [description]="copy.description"
      />

      @switch (store.viewState()) {
        @case ('loading') {
          <section hlmCard class="gap-3 px-6" aria-hidden="true">
            <hlm-skeleton class="h-3 w-56" />
            <hlm-skeleton class="h-7 w-80 max-w-full" />
            <hlm-skeleton class="h-3 w-44" />
          </section>
          <am-table-skeleton [rows]="5" [columnWidths]="skeletonColumnWidths" />
        }
        @case ('ready') {
          @if (store.scopeChanged()) {
            <am-lineage-changed-alert (refresh)="store.refresh()" />
          }
          @if (store.summary(); as summary) {
            @if (store.isAlreadyBlocked()) {
              <am-lineage-blocked-alert
                [blockedTestCount]="summary.blockedTestCount"
                [resolveCasePath]="store.canResolve() ? resolveCasePath : null"
              />
            }
            <am-lineage-summary
              [testId]="testId()"
              [rootLineageId]="summary.rootLineageId"
              [totalTestCount]="summary.totalTestCount"
              [shownCount]="store.itemCount()"
              [hiddenCount]="store.hiddenCount()"
              (refresh)="store.refresh()"
            />
          }

          @if (store.itemCount() > 0) {
            <div class="overflow-x-auto">
              <am-virtual-table
                class="block min-w-[48rem]"
                [caption]="copy.tableCaption"
                [columns]="columns"
                [data]="store.items()"
                [getRowId]="rowId"
                [hasNextPage]="store.hasNextPage()"
                [rowHeight]="rowHeight"
                [viewportHeight]="viewportHeight()"
                [columnWidths]="columnWidths"
              />
            </div>
          } @else if (store.isEmptyPageWithMore() && store.canLoadMore()) {
            <am-lineage-empty-page [pending]="store.isPending()" (loadMore)="store.loadMore()" />
          }

          @if (store.pageError() === 'network') {
            <div hlmAlert variant="destructive" class="bg-destructive/10 border-destructive/20">
              <p hlmAlertTitle class="font-semibold">{{ states.networkError.title }}</p>
              <div class="flex flex-col items-start gap-2.5">
                <p hlmAlertDescription class="text-foreground text-[0.8125rem]">
                  {{ states.networkError.detail }}
                </p>
                <button
                  hlmBtn
                  type="button"
                  variant="outline"
                  size="sm"
                  class="bg-card"
                  (click)="store.retry()"
                >
                  <ng-icon name="lucideRotateCw" aria-hidden="true" />
                  {{ copy.retry }}
                </button>
              </div>
            </div>
          } @else if (store.itemCount() > 0 && store.canLoadMore()) {
            <button
              hlmBtn
              type="button"
              variant="outline"
              class="self-center"
              [attr.aria-busy]="store.isPending() || null"
              [disabled]="store.isPending()"
              (click)="store.loadMore()"
            >
              {{ copy.loadMore }}
            </button>
          }

          <div class="border-border flex flex-wrap items-center justify-end gap-3 border-t pt-1">
            <a hlmBtn variant="ghost" [routerLink]="testReviewLink()">
              <ng-icon name="lucideArrowLeft" aria-hidden="true" />
              {{ copy.backToTestReview }}
            </a>
            @if (store.canBlock()) {
              <button
                hlmBtn
                type="button"
                variant="destructive"
                [disabled]="store.isBlockDisabled()"
                (click)="requestBlock()"
              >
                <ng-icon name="lucideBan" aria-hidden="true" />
                {{ copy.blockLineage }}
              </button>
            }
          </div>
        }
        @case ('reason-required') {
          <section hlmCard class="px-6">
            <form novalidate class="flex flex-col gap-3" (submit)="submitReason($event)">
              <am-reason-field [field]="reasonForm.reason" />
              <button hlmBtn type="submit" class="self-start">
                <ng-icon name="lucideEye" aria-hidden="true" />
                {{ copy.previewWithReason }}
              </button>
            </form>
          </section>
        }
        @case ('senior-required') {
          <am-state-panel
            kind="denied"
            [title]="states.seniorRequired.title"
            [detail]="states.seniorRequired.detail"
          >
            <ng-container [ngTemplateOutlet]="backToTestReview" />
          </am-state-panel>
        }
        @case ('self-moderation') {
          <am-state-panel
            kind="self-moderation"
            [title]="states.selfModeration.title"
            [detail]="states.selfModeration.detail"
          >
            <ng-container [ngTemplateOutlet]="backToTestReview" />
          </am-state-panel>
        }
        @case ('not-found') {
          <am-state-panel
            kind="not-found"
            [title]="states.notFound.title"
            [detail]="states.notFound.detail"
          >
            <ng-container [ngTemplateOutlet]="backToTestReview" />
          </am-state-panel>
        }
        @case ('network-error') {
          <am-state-panel
            kind="network-error"
            [title]="states.networkError.title"
            [detail]="states.networkError.detail"
          >
            <button hlmBtn type="button" variant="outline" (click)="store.retry()">
              <ng-icon name="lucideRotateCw" aria-hidden="true" />
              {{ copy.retry }}
            </button>
          </am-state-panel>
        }
      }
    }

    @if (store.canBlock()) {
      <am-block-lineage-dialog
        [(open)]="blockDialogOpen"
        [target]="store.blockTarget()"
        [blockDisabled]="store.isBlockDisabled()"
        [resolveCasePath]="store.canResolve() ? resolveCasePath : null"
        (refreshPreview)="store.refresh()"
      />
    }

    <ng-template #backToTestReview>
      <a hlmBtn variant="outline" [routerLink]="testReviewLink()">
        <ng-icon name="lucideArrowLeft" aria-hidden="true" />
        {{ copy.backToTestReview }}
      </a>
    </ng-template>
  `,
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
