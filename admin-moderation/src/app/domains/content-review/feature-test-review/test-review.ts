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
} from '../model'
import { ReviewHeader, TestReviewBody } from '../ui'

const FIND_CONTENT_PATH = '/'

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
            [contentId]="review.testId"
            [idLabel]="copy.testIdLabel"
            [reviewReason]="store.reviewReason()"
          >
            @if (store.canPreviewLineage()) {
              <a hlmBtn variant="outline" [routerLink]="lineageLink().commands">
                <ng-icon name="lucideGitFork" aria-hidden="true" />
                {{ copy.previewLineage }}
              </a>
            }
            @if (store.canPurge()) {
              <a
                hlmBtn
                variant="outline"
                class="border-destructive text-destructive hover:text-destructive"
                [routerLink]="purgeLink().commands"
                [queryParams]="purgeLink().queryParams"
              >
                <ng-icon name="lucideTrash2" aria-hidden="true" />
                {{ copy.permanentlyDelete }}
              </a>
            }
          </am-review-header>

          @defer (on idle) {
            <am-test-review-body [content]="review.content" />
          } @placeholder (minimum 200ms) {
            <am-review-skeleton />
          }
        }
      }
      @case ('reason-required') {
        <section hlmCard class="px-6">
          <form novalidate class="flex flex-col gap-3" (submit)="submitReason($event)">
            <div class="flex flex-col gap-1.5">
              <h1 class="flex items-center gap-2.5 text-base font-semibold">
                <ng-icon name="lucideLock" aria-hidden="true" />
                {{ copy.reasonTitle }}
              </h1>
              <p class="text-muted-foreground text-sm">{{ copy.reasonDetail }}</p>
            </div>
            <am-reason-field [field]="reasonForm.reason" />
            <button hlmBtn type="submit" class="self-start">
              <ng-icon name="lucideEye" aria-hidden="true" />
              {{ copy.reviewWithReason }}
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
            {{ copy.retry }}
          </button>
        </am-state-panel>
      }
    }

    <ng-template #backToFindContent>
      <a hlmBtn variant="outline" [routerLink]="findContentPath">
        <ng-icon name="lucideArrowLeft" aria-hidden="true" />
        {{ copy.backToFindContent }}
      </a>
    </ng-template>
  `,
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
