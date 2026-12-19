import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { HlmBadge } from '@spartan-ng/helm/badge'
import { LINEAGE_BLOCK_COPY, LINEAGE_VISIBILITY_LABELS, type LineageVisibility } from '../model'

/** Visibility cell of the lineage table (m08). */
@Component({
  selector: 'am-lineage-visibility-badge',
  imports: [HlmBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span hlmBadge variant="secondary" class="bg-muted text-foreground rounded-md font-semibold">
      {{ label() }}
    </span>
  `,
})
export class LineageVisibilityBadge {
  readonly visibility = input.required<LineageVisibility>()

  protected readonly label = computed(() => LINEAGE_VISIBILITY_LABELS[this.visibility()])
}

/** Status cell of the lineage table (m08): Restricted or Active, always as a word. */
@Component({
  selector: 'am-lineage-status-badge',
  imports: [HlmBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isRestricted()) {
      <span hlmBadge class="bg-destructive/10 text-destructive rounded-md font-semibold">
        {{ copy.restricted }}
      </span>
    } @else {
      <span hlmBadge class="bg-success/10 text-success-foreground rounded-md font-semibold">
        {{ copy.active }}
      </span>
    }
  `,
})
export class LineageStatusBadge {
  readonly isRestricted = input.required<boolean>()

  protected readonly copy = LINEAGE_BLOCK_COPY
}
