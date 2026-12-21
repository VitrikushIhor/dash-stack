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
} from '../model'
import { ReviewHeader, TopicExercises, TopicMaterials } from '../ui'
import { TopicFigure } from './topic-figure'

const FIND_CONTENT_PATH = '/'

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
  template: `
    @switch (store.viewState()) {
      @case ('loading') {
        <am-review-skeleton />
      }
      @case ('ready') {
        @if (store.review(); as review) {
          <am-review-header
            [eyebrow]="copy.eyebrow"
            [title]="review.content.title"
            [visibility]="review.visibility"
            [versionNumber]="review.versionNumber"
            [isRestricted]="review.isRestricted"
            [contentId]="review.topicId"
            [idLabel]="copy.topicIdLabel"
            [reviewReason]="store.reviewReason()"
          >
            @if (store.canPurge()) {
              <a
                hlmBtn
                variant="outline"
                class="border-destructive text-destructive hover:text-destructive"
                [routerLink]="purgeLink().commands"
                [queryParams]="purgeLink().queryParams"
              >
                <ng-icon name="lucideTrash2" aria-hidden="true" />
                {{ copy.permanentlyDeleteTopic }}
              </a>
            }
          </am-review-header>

          <div hlmTabs [tab]="initialTab()">
            <div hlmTabsList class="h-10" [attr.aria-label]="copy.tabsLabel">
              <button hlmTabsTrigger="materials" class="px-3.5">{{ copy.materials }}</button>
              <button hlmTabsTrigger="exercises" class="px-3.5">
                {{ copy.exercises(review.exercises.length) }}
              </button>
            </div>
            <div hlmTabsContent="materials" class="mt-3">
              <am-topic-materials
                [document]="review.content.materials"
                [figureTemplate]="figureTemplate"
              />
            </div>
            <div hlmTabsContent="exercises" class="mt-3">
              <ng-template hlmTabsContentLazy>
                <am-topic-exercises
                  [exercises]="review.exercises"
                  [highlightedTestId]="highlightedTestId()"
                  [canPreviewLineage]="store.canPreviewLineage()"
                />
              </ng-template>
            </div>
          </div>

          <ng-template #figureTemplate let-figure>
            @defer (on viewport) {
              <am-topic-figure
                [topicId]="review.topicId"
                [assetId]="figure.assetId"
                [caption]="figure.caption"
                [reason]="store.reviewReason()"
              />
            } @placeholder {
              <div class="flex flex-col gap-1.5">
                <div class="bg-muted h-30 rounded-lg"></div>
                @if (figure.caption) {
                  <p class="text-muted-foreground text-xs">{{ figure.caption }}</p>
                }
              </div>
            }
          </ng-template>
        }
      }
      @case ('reason-required') {
        <section hlmCard class="px-6">
          <form novalidate class="flex flex-col gap-3" (submit)="submitReason($event)">
            <div class="flex flex-col gap-1.5">
              <h1 class="flex items-center gap-2.5 text-base font-semibold">
                <ng-icon name="lucideLock" aria-hidden="true" />
                {{ testCopy.reasonTitle }}
              </h1>
              <p class="text-muted-foreground text-sm">{{ testCopy.reasonDetail }}</p>
            </div>
            <am-reason-field [field]="reasonForm.reason" />
            <button hlmBtn type="submit" class="self-start">
              <ng-icon name="lucideEye" aria-hidden="true" />
              {{ testCopy.reviewWithReason }}
            </button>
          </form>
        </section>
      }
      @case ('private') {
        <am-state-panel
          [headingLevel]="1"
          kind="denied"
          [title]="states.private.title"
          [detail]="states.private.detail"
        >
          <ng-container [ngTemplateOutlet]="backToFindContent" />
        </am-state-panel>
      }
      @case ('not-found') {
        <am-state-panel
          [headingLevel]="1"
          kind="not-found"
          [title]="states.notFound.title"
          [detail]="states.notFound.detail"
        >
          <ng-container [ngTemplateOutlet]="backToFindContent" />
        </am-state-panel>
      }
      @case ('self-moderation') {
        <am-state-panel
          [headingLevel]="1"
          kind="self-moderation"
          [title]="states.selfModeration.title"
          [detail]="states.selfModeration.detail"
        >
          <ng-container [ngTemplateOutlet]="backToFindContent" />
        </am-state-panel>
      }
      @case ('invalid-content') {
        <am-state-panel
          [headingLevel]="1"
          kind="not-found"
          [title]="states.invalidContent.title"
          [detail]="states.invalidContent.detail"
        >
          <ng-container [ngTemplateOutlet]="backToFindContent" />
        </am-state-panel>
      }
      @case ('network-error') {
        <am-state-panel
          [headingLevel]="1"
          kind="network-error"
          [title]="states.networkError.title"
          [detail]="states.networkError.detail"
        >
          <button hlmBtn type="button" variant="outline" (click)="store.retry()">
            <ng-icon name="lucideRotateCw" aria-hidden="true" />
            {{ testCopy.retry }}
          </button>
        </am-state-panel>
      }
    }

    <ng-template #backToFindContent>
      <a hlmBtn variant="outline" [routerLink]="findContentPath">
        <ng-icon name="lucideArrowLeft" aria-hidden="true" />
        {{ testCopy.backToFindContent }}
      </a>
    </ng-template>
  `,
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
