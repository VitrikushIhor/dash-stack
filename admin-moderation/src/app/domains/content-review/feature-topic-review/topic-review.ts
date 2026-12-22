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
  lucideLock,
  lucideRotateCw,
  lucideTrash2,
} from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmCardImports } from '@spartan-ng/helm/card'
import { HlmTabsImports } from '@spartan-ng/helm/tabs'
import { ReasonField, ReviewSkeleton, StatePanel } from '../../../shared/ui'
import { validateReason } from '../../../shared/util'
import { RecentlyOpenedStore, TopicReviewStore, type TopicReviewRequest } from '../data'
import {
  TEST_REVIEW_COPY,
  TOPIC_REVIEW_COPY,
  TOPIC_REVIEW_STATE_COPY,
  highlightedExercise,
  purgeTargetLink,
  readReviewReason,
  type TopicReviewTab,
  FIND_CONTENT_PATH,
} from '../model'
import { ReviewHeader, TopicExercises, TopicMaterials } from '../ui'
import { TopicFigure } from './topic-figure'

/**
 * Topic review (`/topics/:topicId`, logic map §5, m06, m07). Opening the page sends exactly one
 * `reviewLearningTopic` request (an audit event): the route's topic ID plus the reason Find content
 * passed in navigation state. Tabs, the exercise accordion and `?exercise=` work on the loaded
 * review only; a reason typed here is sent only by "Review with reason".
 */
@Component({
  selector: 'am-topic-review',
  imports: [
    NgIcon,
    NgTemplateOutlet,
    RouterLink,
    HlmButton,
    HlmCardImports,
    HlmTabsImports,
    ReasonField,
    ReviewHeader,
    ReviewSkeleton,
    StatePanel,
    TopicExercises,
    TopicFigure,
    TopicMaterials,
  ],
  providers: [
    TopicReviewStore,
    RecentlyOpenedStore,
    provideIcons({ lucideArrowLeft, lucideEye, lucideLock, lucideRotateCw, lucideTrash2 }),
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex max-w-[67.5rem] flex-col gap-5' },
  templateUrl: './topic-review.html',
})
export class TopicReview {
  private readonly router = inject(Router)
  private readonly recent = inject(RecentlyOpenedStore)
  protected readonly store = inject(TopicReviewStore)

  /** `:topicId`, bound by `withComponentInputBinding`. */
  readonly topicId = input.required<string>()
  /** `?exercise=` (`HIGHLIGHT_EXERCISE_QUERY_PARAM`): the exercise test ID to open and reveal. */
  readonly exercise = input<string>()

  protected readonly copy = TOPIC_REVIEW_COPY
  protected readonly testCopy = TEST_REVIEW_COPY
  protected readonly states = TOPIC_REVIEW_STATE_COPY
  protected readonly findContentPath = FIND_CONTENT_PATH

  protected readonly purgeLink = computed(() => purgeTargetLink('topic', this.topicId()))

  /** The `?exercise=` test ID when the topic has that exercise, else `null`. */
  protected readonly highlightedTestId = computed(() => {
    const review = this.store.review()
    if (review === null) return null
    return highlightedExercise(review.exercises, this.exercise())?.testId ?? null
  })
  /** An exercise link opens the Exercises tab; otherwise Materials comes first (m06, m07). */
  protected readonly initialTab = computed((): TopicReviewTab =>
    this.highlightedTestId() === null ? 'materials' : 'exercises'
  )

  private readonly reasonModel = signal({ reason: '' })
  protected readonly reasonForm = form(this.reasonModel, (path) => validateReason(path.reason))

  /** Tracks only the topic ID; the navigation reason is read once per topic ID. */
  private readonly request = computed((): TopicReviewRequest => ({
    topicId: this.topicId(),
    reason: untracked(() => this.navigationReason()),
  }))

  constructor() {
    this.store.open(this.request)

    // Writes "Recently opened" to localStorage once the title is known (ARCHITECTURE.md §6).
    effect(() => {
      const review = this.store.review()
      if (review === null) return
      untracked(() => {
        const exerciseId = this.highlightedTestId()
        this.recent.add({
          kind: 'topic',
          id: review.topicId,
          ...(exerciseId === null ? {} : { exerciseId }),
          openedAt: new Date().toISOString(),
          title: review.content.title,
        })
      })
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
