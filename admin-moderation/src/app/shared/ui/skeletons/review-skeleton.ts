import { ChangeDetectionStrategy, Component } from '@angular/core'
import { HlmCard } from '@spartan-ng/helm/card'
import { HlmSkeleton } from '@spartan-ng/helm/skeleton'
import { LOADING_LABEL } from './loading-label'

/** Placeholder for a test or topic review while it loads (m20 "Skeleton · review"). */
@Component({
  selector: 'am-review-skeleton',
  imports: [HlmCard, HlmSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './review-skeleton.html',
})
export class ReviewSkeleton {
  protected readonly loadingLabel = LOADING_LABEL
}
