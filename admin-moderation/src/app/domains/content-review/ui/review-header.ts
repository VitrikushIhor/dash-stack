import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
  lucideBan,
  lucideEye,
  lucideInfo,
  lucideLink,
  lucideLock,
  lucideTriangleAlert,
} from '@ng-icons/lucide'
import { HlmAlertImports } from '@spartan-ng/helm/alert'
import { HlmBadge } from '@spartan-ng/helm/badge'
import { CopyId } from '../../../shared/ui'
import { TEST_REVIEW_COPY, VISIBILITY_LABELS, type TestVisibility } from '../model'
import { VISIBILITY_ICONS } from './review-header.model'

/**
 * Header of a test or topic review (m04, m06, m07): eyebrow, title, visibility / version /
 * restricted badges and the ID with copy; actions are projected on the right. Under it the audit
 * banner, or for private content opened with a reason the warning that quotes the reason (m07).
 */
@Component({
  selector: 'am-review-header',
  imports: [NgIcon, HlmAlertImports, HlmBadge, CopyId],
  providers: [
    provideIcons({ lucideBan, lucideEye, lucideInfo, lucideLink, lucideLock, lucideTriangleAlert }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-5' },
  templateUrl: './review-header.html',
})
export class ReviewHeader {
  readonly eyebrow = input.required<string>()
  readonly title = input.required<string>()
  readonly visibility = input.required<TestVisibility>()
  readonly versionNumber = input.required<number>()
  readonly isRestricted = input.required<boolean>()
  readonly contentId = input.required<string>()
  /** Names the copy button: "Copy <label>". */
  readonly idLabel = input.required<string>()
  /** The reason the review was opened with, or `null`. */
  readonly reviewReason = input<string | null>(null)

  protected readonly copy = TEST_REVIEW_COPY
  protected readonly visibilityLabel = computed(() => VISIBILITY_LABELS[this.visibility()])
  protected readonly visibilityIcon = computed(() => VISIBILITY_ICONS[this.visibility()])
  protected readonly privateReason = computed(() =>
    this.visibility() === 'PRIVATE' ? this.reviewReason() : null
  )
}
