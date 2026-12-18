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
  template: `
    <section hlmCard class="gap-3 px-6">
      <div class="flex flex-col gap-3" aria-hidden="true">
        <hlm-skeleton class="h-3.5 w-[30%]" />
        <hlm-skeleton class="h-7 w-[70%]" />
        <div class="flex gap-2">
          <hlm-skeleton class="h-5 w-16" />
          <hlm-skeleton class="h-5 w-20" />
        </div>
        <hlm-skeleton class="h-11 rounded-lg" />
        <hlm-skeleton class="h-11 rounded-lg" />
        <hlm-skeleton class="h-11 rounded-lg" />
      </div>
      <span role="status" class="sr-only">{{ loadingLabel }}</span>
    </section>
  `,
})
export class ReviewSkeleton {
  protected readonly loadingLabel = LOADING_LABEL
}
