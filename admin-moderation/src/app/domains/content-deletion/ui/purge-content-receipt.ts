import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { ReceiptCard, type ReceiptRow } from '../../../shared/ui'
import {
  PURGE_COPY,
  PURGE_KIND_LABELS,
  formatPurgedAt,
  purgeKindOf,
  type PurgeReceipt,
} from '../model'

/**
 * Deletion receipt (m16): target kind and ID with copy, deleted at, tests deleted ("(topic
 * exercises)" for a topic) and attempts deleted from the response, then "Copy details".
 */
@Component({
  selector: 'am-purge-content-receipt',
  imports: [ReceiptCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `<am-receipt-card [title]="title()" [rows]="rows()" />`,
})
export class PurgeContentReceipt {
  readonly receipt = input.required<PurgeReceipt>()

  protected readonly title = computed(() => {
    const receipt = this.receipt()
    return PURGE_COPY.receiptTitle(receipt.purgedTestCount, receipt.deletedAttemptCount)
  })
  protected readonly rows = computed((): readonly ReceiptRow[] => {
    const receipt = this.receipt()
    const kind = purgeKindOf(receipt.targetKind)
    return [
      {
        label: PURGE_COPY.target,
        value: receipt.targetId,
        isId: true,
        idLabel: PURGE_COPY.targetIdLabel,
        tag: kind === null ? receipt.targetKind : PURGE_KIND_LABELS[kind],
      },
      { label: PURGE_COPY.deletedAt, value: formatPurgedAt(receipt.purgedAt) },
      {
        label: PURGE_COPY.testsDeleted,
        value:
          kind === 'topic'
            ? PURGE_COPY.topicExercises(receipt.purgedTestCount)
            : receipt.purgedTestCount,
      },
      { label: PURGE_COPY.attemptsDeleted, value: receipt.deletedAttemptCount },
    ]
  })
}
