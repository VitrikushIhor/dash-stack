import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { RouterLink } from '@angular/router'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideArrowLeft, lucideCircleCheck } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { ReceiptCard, type ReceiptRow } from '../../../shared/ui'
import { BLOCK_LINEAGE_COPY, RESOLVE_CASE_ID_PARAM, type BlockLineageReceipt } from '../model'

/**
 * Block receipt (m12): the Case ID large with copy and the note to keep it, then the counts from the
 * response. "Resolve this case later…" opens `/cases/resolve?caseId=<caseId>` (AM5-F1 pre-fills it).
 */
@Component({
  selector: 'am-lineage-block-receipt',
  imports: [NgIcon, RouterLink, HlmButton, ReceiptCard],
  providers: [provideIcons({ lucideArrowLeft, lucideCircleCheck })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <am-receipt-card [title]="title()" [rows]="rows()">
      @if (resolveCasePath(); as path) {
        <a hlmBtn size="sm" [routerLink]="path" [queryParams]="resolveCaseQuery()">
          <ng-icon name="lucideCircleCheck" aria-hidden="true" />
          {{ copy.resolveLater }}
        </a>
      }
      <a hlmBtn variant="outline" size="sm" [routerLink]="testReviewLink()">
        <ng-icon name="lucideArrowLeft" aria-hidden="true" />
        {{ copy.backToTestReview }}
      </a>
    </am-receipt-card>
  `,
})
export class LineageBlockReceipt {
  readonly receipt = input.required<BlockLineageReceipt>()
  readonly testReviewLink = input.required<readonly string[]>()
  /** Router path of "Resolve this case later…", or `null` when the role cannot resolve cases. */
  readonly resolveCasePath = input<string | null>(null)

  protected readonly copy = BLOCK_LINEAGE_COPY

  protected readonly title = computed(() =>
    BLOCK_LINEAGE_COPY.receiptTitle(this.receipt().affectedTestCount)
  )
  protected readonly resolveCaseQuery = computed(() => ({
    [RESOLVE_CASE_ID_PARAM]: this.receipt().caseId,
  }))
  protected readonly rows = computed((): readonly ReceiptRow[] => {
    const receipt = this.receipt()
    return [
      {
        label: BLOCK_LINEAGE_COPY.caseId,
        value: receipt.caseId,
        isId: true,
        isProminent: true,
        note: BLOCK_LINEAGE_COPY.caseIdNote,
      },
      { label: BLOCK_LINEAGE_COPY.affectedTests, value: receipt.affectedTestCount },
      { label: BLOCK_LINEAGE_COPY.rootLineage, value: receipt.rootLineageId, isId: true },
      { label: BLOCK_LINEAGE_COPY.scopeRevision, value: receipt.scopeRevision },
    ]
  })
}
