import { NgTemplateOutlet } from '@angular/common'
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core'
import { form } from '@angular/forms/signals'
import { Router, RouterLink } from '@angular/router'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
  lucideArrowLeft,
  lucideEye,
  lucideGitFork,
  lucideLock,
  lucideRotateCw,
  lucideTrash2,
} from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmCardImports } from '@spartan-ng/helm/card'
import { ReasonField, ReviewSkeleton, StatePanel } from '../../../shared/ui'
import { validateReason } from '../../../shared/util'
import { RecentlyOpenedStore, TestReviewStore, type TestReviewRequest } from '../data'
import {
  REVIEW_STATE_COPY,
  TEST_REVIEW_COPY,
  lineagePreviewLink,
  purgeTargetLink,
  readReviewReason,
  FIND_CONTENT_PATH,
} from '../model'
import { ReviewHeader, TestReviewBody } from '../ui'

/**
 * Test review (`/tests/:testId`, logic map §4, m04, m05). Opening the page sends exactly one
 * `reviewLearningTest` request (an audit event): the route's test ID plus the reason Find content
 * passed in navigation state. A reason typed here is sent only by "Review with reason".
 */
@Component({
  selector: 'am-test-review',
  imports: [
    NgIcon,
    NgTemplateOutlet,
    RouterLink,
    HlmButton,
    HlmCardImports,
    ReasonField,
    ReviewSkeleton,
    StatePanel,
    ReviewHeader,
    TestReviewBody,
  ],
  providers: [
    TestReviewStore,
    RecentlyOpenedStore,
    provideIcons({
      lucideArrowLeft,
      lucideEye,
      lucideGitFork,
      lucideLock,
      lucideRotateCw,
      lucideTrash2,
    }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex max-w-[67.5rem] flex-col gap-5' },
  templateUrl: './test-review.html',
})
export class TestReview {
  private readonly router = inject(Router)
  private readonly recent = inject(RecentlyOpenedStore)
  protected readonly store = inject(TestReviewStore)

  /** `:testId`, bound by `withComponentInputBinding`. */
  readonly testId = input.required<string>()

  protected readonly copy = TEST_REVIEW_COPY
  protected readonly states = REVIEW_STATE_COPY
  protected readonly findContentPath = FIND_CONTENT_PATH

  protected readonly lineageLink = computed(() => lineagePreviewLink(this.testId()))
  protected readonly purgeLink = computed(() => purgeTargetLink('test', this.testId()))

  private readonly reasonModel = signal({ reason: '' })
  protected readonly reasonForm = form(this.reasonModel, (path) => validateReason(path.reason))

  /** Tracks only the test ID; the navigation reason is read once per test ID. */
  private readonly request = computed((): TestReviewRequest => ({
    testId: this.testId(),
    reason: untracked(() => this.navigationReason()),
  }))

  constructor() {
    this.store.open(this.request)

    // Writes "Recently opened" to localStorage once the title is known (ARCHITECTURE.md §6).
    effect(() => {
      const review = this.store.review()
      if (review === null) return
      untracked(() =>
        this.recent.add({
          kind: 'test',
          id: review.testId,
          openedAt: new Date().toISOString(),
          title: review.content.title,
        })
      )
    })
  }

  protected submitReason(event: SubmitEvent): void {
    event.preventDefault()
    const field = this.reasonForm.reason
    field().markAsTouched()
    if (field().invalid()) {
      field().focusBoundControl()
      return
    }
    this.store.submitReason(this.reasonModel().reason)
  }

  private navigationReason(): string | null {
    const navigation = this.router.currentNavigation() ?? this.router.lastSuccessfulNavigation()
    return readReviewReason(navigation?.extras.state)
  }
}
