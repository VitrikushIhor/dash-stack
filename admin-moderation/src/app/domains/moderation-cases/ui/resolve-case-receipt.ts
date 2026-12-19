import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { ReceiptCard, type ReceiptRow } from '../../../shared/ui'
import {
  CASE_STATE_LABELS,
  RESOLVE_CASE_COPY,
  formatCaseDate,
  formatCaseDateTime,
  type ResolveCaseReceipt as Receipt,
} from '../model'

/**
 * Resolve receipt (m14): Case ID with copy, state badge, closed at, evidence kept until and the
 * lifted test and topic restriction counts from the response, then "Copy details".
 */
@Component({
  selector: 'am-resolve-case-receipt',
  imports: [ReceiptCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `<am-receipt-card [title]="title()" [rows]="rows()" />`,
})
export class ResolveCaseReceipt {
  readonly receipt = input.required<Receipt>()

  protected readonly title = computed(() => {
    const receipt = this.receipt()
    return RESOLVE_CASE_COPY.receiptTitle(
      receipt.liftedTestRestrictionCount,
      receipt.liftedTopicRestrictionCount
    )
  })
  protected readonly rows = computed((): readonly ReceiptRow[] => {
    const receipt = this.receipt()
    return [
      { label: RESOLVE_CASE_COPY.caseId, value: receipt.caseId, isId: true },
      {
        label: RESOLVE_CASE_COPY.state,
        value: CASE_STATE_LABELS[receipt.state] ?? receipt.state,
        isBadge: true,
      },
      { label: RESOLVE_CASE_COPY.closedAt, value: formatCaseDateTime(receipt.closedAt) },
      {
        label: RESOLVE_CASE_COPY.evidenceKeptUntil,
        value: formatCaseDate(receipt.evidenceExpiresAt),
      },
      {
        label: RESOLVE_CASE_COPY.lifted,
        value: RESOLVE_CASE_COPY.liftedCounts(
          receipt.liftedTestRestrictionCount,
          receipt.liftedTopicRestrictionCount
        ),
      },
    ]
  })
}
