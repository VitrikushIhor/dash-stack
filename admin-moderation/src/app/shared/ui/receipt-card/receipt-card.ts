import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCircleCheck, lucideCopy, lucideInfo } from '@ng-icons/lucide'
import { HlmBadge } from '@spartan-ng/helm/badge'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmCardImports } from '@spartan-ng/helm/card'
import { CopyId, copyWithToast } from '../copy-id'
import { ReceiptRow, ReceiptTone, formatReceiptDetails } from './receipt-card.model'

/**
 * Success receipt (§9): `role="status"` heading, key/value rows from the response, then the
 * projected actions and "Copy details" last.
 */
@Component({
  selector: 'am-receipt-card',
  imports: [NgIcon, HlmBadge, HlmButton, HlmCardImports, CopyId],
  providers: [provideIcons({ lucideCircleCheck, lucideCopy, lucideInfo })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './receipt-card.html',
})
export class ReceiptCard {
  readonly title = input.required<string>()
  readonly rows = input.required<readonly ReceiptRow[]>()
  readonly tone = input<ReceiptTone>('success')

  private readonly details = computed(() => formatReceiptDetails(this.title(), this.rows()))

  protected copyDetails(): Promise<boolean> {
    return copyWithToast(this.details())
  }
}
