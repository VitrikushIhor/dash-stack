import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
} from '@angular/core'
import { RouterLink } from '@angular/router'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideBan, lucideChevronRight, lucideGitFork } from '@ng-icons/lucide'
import { BrnAccordionImports } from '@spartan-ng/brain/accordion'
import { HlmAccordionImports } from '@spartan-ng/helm/accordion'
import { HlmBadge } from '@spartan-ng/helm/badge'
import { HlmButton } from '@spartan-ng/helm/button'
import { CopyId, ReviewSkeleton } from '../../../shared/ui'
import {
  TEST_REVIEW_COPY,
  TOPIC_REVIEW_COPY,
  lineagePreviewLink,
  type TopicExercise,
} from '../model'
import { TestReviewBody } from './test-review-body'
import { prefersReducedMotion } from './topic-exercises.model'

/**
 * The exercises of a topic (logic map §5, m06): an accordion with one item per exercise. Each
 * header has the number, title, Active / Restricted badge, version, test ID with copy and, for
 * Senior and Admin, "Preview lineage block". The panel reuses the test review renderers, deferred.
 *
 * - Spartan's Brain accordion gives the trigger `aria-expanded` / `aria-controls` and the panel
 *   its labelled region. The header actions sit next to the trigger, never inside it, because a
 *   link or button inside a button is invalid and unreachable for assistive technology.
 * - `BrnAccordion` handles arrow / Home / End / Enter / Space on the whole accordion and prevents
 *   their default. Keydown in the actions and panels stops at their container, so Enter still
 *   follows a link and Space still presses the copy button.
 * - The exercise from `?exercise=` starts open; after the first render it is scrolled to the top
 *   (instantly under `prefers-reduced-motion`) and its trigger gets focus, so keyboard and screen
 *   reader users land where the link pointed. Without a highlight the first exercise is open (m06).
 */
@Component({
  selector: 'am-topic-exercises',
  imports: [
    NgIcon,
    RouterLink,
    BrnAccordionImports,
    HlmAccordionImports,
    HlmBadge,
    HlmButton,
    CopyId,
    ReviewSkeleton,
    TestReviewBody,
  ],
  providers: [provideIcons({ lucideBan, lucideChevronRight, lucideGitFork })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './topic-exercises.html',
})
export class TopicExercises {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)

  readonly exercises = input.required<readonly TopicExercise[]>()
  /** The test ID from `?exercise=` that exists in this topic, or `null`. */
  readonly highlightedTestId = input<string | null>(null)
  readonly canPreviewLineage = input(false)

  protected readonly copy = TOPIC_REVIEW_COPY
  protected readonly testCopy = TEST_REVIEW_COPY
  protected readonly rows = computed(() =>
    this.exercises().map((exercise) => ({
      exercise,
      title: TOPIC_REVIEW_COPY.exerciseTitle(exercise.number, exercise.content.title),
      lineage: lineagePreviewLink(exercise.testId).commands,
    }))
  )
  protected readonly openTestId = computed(
    () => this.highlightedTestId() ?? this.exercises()[0]?.testId ?? null
  )

  constructor() {
    afterNextRender(() => this.revealHighlighted())
  }

  private revealHighlighted(): void {
    const testId = this.highlightedTestId()
    if (testId === null) return
    const trigger = Array.from(
      this.host.nativeElement.querySelectorAll<HTMLElement>('[data-exercise-trigger]')
    ).find((element) => element.dataset['exerciseTrigger'] === testId)
    if (trigger === undefined) return
    trigger
      .closest('section')
      ?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    trigger.focus({ preventScroll: true })
  }
}
