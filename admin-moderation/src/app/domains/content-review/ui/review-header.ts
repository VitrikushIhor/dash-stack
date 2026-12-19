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

const VISIBILITY_ICONS: Record<TestVisibility, string> = {
  PUBLIC: 'lucideEye',
  UNLISTED: 'lucideLink',
  PRIVATE: 'lucideLock',
}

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
  template: `
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div class="flex min-w-0 flex-col gap-2">
        <p class="text-muted-foreground text-[0.8125rem] font-semibold">{{ eyebrow() }}</p>
        <h1 class="text-[1.625rem] leading-8 font-bold tracking-tight">{{ title() }}</h1>
        <div class="flex flex-wrap items-center gap-1.5">
          <span
            hlmBadge
            variant="secondary"
            class="bg-muted text-foreground rounded-md font-semibold"
          >
            <ng-icon [name]="visibilityIcon()" aria-hidden="true" />
            {{ visibilityLabel() }}
          </span>
          <span hlmBadge variant="outline" class="rounded-md font-semibold">
            {{ copy.version(versionNumber()) }}
          </span>
          @if (isRestricted()) {
            <span hlmBadge variant="destructive" class="rounded-md font-semibold">
              <ng-icon name="lucideBan" aria-hidden="true" />
              {{ copy.restricted }}
            </span>
          }
          <am-copy-id class="ms-2" display="full" [value]="contentId()" [label]="idLabel()" />
        </div>
      </div>
      <div class="flex flex-wrap gap-2 empty:hidden">
        <ng-content />
      </div>
    </div>

    @if (privateReason(); as reason) {
      <div hlmAlert role="status" class="bg-warning/20 border-warning/30">
        <ng-icon name="lucideTriangleAlert" class="text-warning-foreground" aria-hidden="true" />
        <p hlmAlertTitle class="text-warning-foreground font-semibold">
          {{ copy.reviewedWithReasonTitle }}
        </p>
        <p hlmAlertDescription class="text-foreground text-[0.8125rem]">
          {{ copy.reviewedWithReasonDetail(reason) }}
        </p>
      </div>
    } @else {
      <div hlmAlert role="status" class="bg-primary/10 border-primary/20">
        <ng-icon name="lucideInfo" class="text-primary" aria-hidden="true" />
        <p hlmAlertTitle class="text-primary font-semibold">{{ copy.auditTitle }}</p>
        <p hlmAlertDescription class="text-foreground text-[0.8125rem]">{{ copy.auditDetail }}</p>
      </div>
    }
  `,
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
