import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { HlmBadge } from '@spartan-ng/helm/badge'
import { LINEAGE_VISIBILITY_LABELS, type LineageVisibility } from '../model'

/** Visibility cell of the lineage table (m08). */
@Component({
  selector: 'am-lineage-visibility-badge',
  imports: [HlmBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lineage-visibility-badge.html',
})
export class LineageVisibilityBadge {
  readonly visibility = input.required<LineageVisibility>()

  protected readonly label = computed(() => LINEAGE_VISIBILITY_LABELS[this.visibility()])
}
