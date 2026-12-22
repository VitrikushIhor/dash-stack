import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { HlmBadge } from '@spartan-ng/helm/badge'
import { LINEAGE_BLOCK_COPY } from '../model'

/** Status cell of the lineage table (m08): Restricted or Active, always as a word. */
@Component({
  selector: 'am-lineage-status-badge',
  imports: [HlmBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lineage-status-badge.html',
})
export class LineageStatusBadge {
  readonly isRestricted = input.required<boolean>()

  protected readonly copy = LINEAGE_BLOCK_COPY
}
