import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideBan, lucideEye, lucideInfo, lucideLink, lucideLock } from '@ng-icons/lucide'
import { HlmAlertImports } from '@spartan-ng/helm/alert'
import { HlmBadge } from '@spartan-ng/helm/badge'
import { CopyId } from '../../../shared/ui'
import { TEST_REVIEW_COPY, VISIBILITY_LABELS, type TestReview, type TestVisibility } from '../model'

const VISIBILITY_ICONS: Record<TestVisibility, string> = {
  PUBLIC: 'lucideEye',
  UNLISTED: 'lucideLink',
  PRIVATE: 'lucideLock',
}

/**
 * Header of a test review (m04): eyebrow, title, visibility / version / restricted badges and the
 * test ID with copy; actions are projected on the right; the audit banner sits under it.
 */
@Component({
  selector: 'am-test-review-header',
  imports: [NgIcon, HlmAlertImports, HlmBadge, CopyId],
  providers: [provideIcons({ lucideBan, lucideEye, lucideInfo, lucideLink, lucideLock })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-5' },
  template: `
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div class="flex min-w-0 flex-col gap-2">
        <p class="text-muted-foreground text-[0.8125rem] font-semibold">{{ copy.eyebrow }}</p>
        <h1 class="text-[1.625rem] leading-8 font-bold tracking-tight">
          {{ review().content.title }}
        </h1>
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
            {{ copy.version(review().versionNumber) }}
          </span>
          @if (review().isRestricted) {
            <span hlmBadge variant="destructive" class="rounded-md font-semibold">
              <ng-icon name="lucideBan" aria-hidden="true" />
              {{ copy.restricted }}
            </span>
          }
          <am-copy-id
            class="ms-2"
            display="full"
            [value]="review().testId"
            [label]="copy.testIdLabel"
          />
        </div>
      </div>
      <div class="flex flex-wrap gap-2 empty:hidden">
        <ng-content />
      </div>
    </div>

    <div hlmAlert role="status" class="bg-primary/10 border-primary/20">
      <ng-icon name="lucideInfo" class="text-primary" aria-hidden="true" />
      <p hlmAlertTitle class="text-primary font-semibold">{{ copy.auditTitle }}</p>
      <p hlmAlertDescription class="text-foreground text-[0.8125rem]">{{ copy.auditDetail }}</p>
    </div>
  `,
})
export class TestReviewHeader {
  readonly review = input.required<TestReview>()

  protected readonly copy = TEST_REVIEW_COPY
  protected readonly visibilityLabel = computed(() => VISIBILITY_LABELS[this.review().visibility])
  protected readonly visibilityIcon = computed(() => VISIBILITY_ICONS[this.review().visibility])
}
