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

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

function prefersReducedMotion(): boolean {
  return globalThis.matchMedia?.(REDUCED_MOTION_QUERY).matches ?? false
}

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
  template: `
    @if (exercises().length === 0) {
      <p class="bg-card text-muted-foreground rounded-[0.875rem] border px-6 py-8 text-center">
        {{ copy.noExercises }}
      </p>
    } @else {
      <div hlmAccordion type="multiple" class="gap-2">
        @for (row of rows(); track row.exercise.testId) {
          @let exercise = row.exercise;
          <section
            hlmAccordionItem
            class="bg-card text-card-foreground scroll-mt-4 overflow-hidden rounded-[0.875rem] border"
            [class.border-primary]="exercise.testId === highlightedTestId()"
            [isOpened]="exercise.testId === openTestId()"
          >
            <div class="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
              <h2 brnAccordionHeader class="flex min-w-0 flex-1">
                <button
                  brnAccordionTrigger
                  class="group/trigger focus-visible:ring-ring flex min-w-0 flex-1 items-center gap-3 rounded-md py-1 text-start text-[0.9375rem] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                  [attr.data-exercise-trigger]="exercise.testId"
                >
                  <ng-icon
                    name="lucideChevronRight"
                    class="text-muted-foreground shrink-0 transition-transform group-aria-expanded/trigger:rotate-90 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                  <span
                    class="bg-muted flex size-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold"
                    >{{ exercise.number }}</span
                  >
                  <span class="min-w-0 truncate">{{ row.title }}</span>
                </button>
              </h2>
              <!-- Not interactive: only keeps BrnAccordion's key handling away from these controls. -->
              <!-- eslint-disable-next-line @angular-eslint/template/interactive-supports-focus -->
              <div class="flex flex-wrap items-center gap-1.5" (keydown)="$event.stopPropagation()">
                @if (exercise.isRestricted) {
                  <span hlmBadge variant="destructive" class="rounded-md font-semibold">
                    <ng-icon name="lucideBan" aria-hidden="true" />
                    {{ testCopy.restricted }}
                  </span>
                } @else {
                  <span
                    hlmBadge
                    variant="secondary"
                    class="bg-success/10 text-success-foreground rounded-md font-semibold"
                    >{{ copy.active }}</span
                  >
                }
                <span hlmBadge variant="outline" class="rounded-md font-semibold">
                  {{ testCopy.version(exercise.versionNumber) }}
                </span>
                <am-copy-id
                  display="short"
                  [value]="exercise.testId"
                  [label]="copy.exerciseIdLabel"
                />
                @if (canPreviewLineage()) {
                  <a hlmBtn variant="outline" size="sm" class="ms-1" [routerLink]="row.lineage">
                    <ng-icon name="lucideGitFork" aria-hidden="true" />
                    {{ testCopy.previewLineage }}
                  </a>
                }
              </div>
            </div>
            <hlm-accordion-content (keydown)="$event.stopPropagation()">
              <ng-template hlmAccordionContentLazy>
                <div class="border-t">
                  @defer (on idle) {
                    <am-test-review-body [content]="exercise.content" [framed]="false" />
                  } @placeholder (minimum 200ms) {
                    <am-review-skeleton />
                  }
                </div>
              </ng-template>
            </hlm-accordion-content>
          </section>
        }
      </div>
    }
  `,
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
