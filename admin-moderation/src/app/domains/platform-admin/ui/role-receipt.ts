import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { ReceiptCard, type ReceiptRow } from '../../../shared/ui'
import {
  PLATFORM_ROLES_COPY,
  PLATFORM_ROLE_LABELS,
  ROLE_RECEIPT_TITLES,
  type RoleReceipt,
} from '../model'

const copy = PLATFORM_ROLES_COPY

/**
 * Role receipt (m18): User ID with copy, the role badge and, when something changed, the new
 * revision; "No change" is neutral and has no revision. A revoke shows the user ID only.
 */
@Component({
  selector: 'am-role-receipt',
  imports: [ReceiptCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `<am-receipt-card [title]="title()" [rows]="rows()" [tone]="tone()" />`,
})
export class RoleReceiptCard {
  readonly receipt = input.required<RoleReceipt>()

  protected readonly title = computed(() => ROLE_RECEIPT_TITLES[this.receipt().kind])
  protected readonly tone = computed(() =>
    this.receipt().kind === 'unchanged' ? 'neutral' : 'success'
  )
  protected readonly rows = computed((): readonly ReceiptRow[] => {
    const { kind, userId, role, revision } = this.receipt()
    const rows: ReceiptRow[] = [{ label: copy.userIdLabel, value: userId, isId: true }]
    if (role !== null) {
      rows.push({ label: copy.receiptRole, value: PLATFORM_ROLE_LABELS[role], isBadge: true })
    }
    if (kind !== 'unchanged' && revision !== null) {
      rows.push({ label: copy.receiptRevision, value: revision })
    }
    return rows
  })
}
