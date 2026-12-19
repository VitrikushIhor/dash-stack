import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { HlmBadge } from '@spartan-ng/helm/badge'
import {
  QUESTION_KIND_LABELS,
  TEST_REVIEW_COPY,
  isBlankDocument,
  type NumberedQuestion,
} from '../model'
import { ChoiceOptions } from './choice-options'
import { GapAnswers } from './gap-answers'
import { MatchingPairs } from './matching-pairs'
import { RichText } from './rich-text'

/**
 * One read-only question (logic map §4, m04): number, type, prompt, the correct answer by type and
 * the explanation under it. Learner answers are never shown.
 */
@Component({
  selector: 'am-review-question',
  imports: [HlmBadge, ChoiceOptions, GapAnswers, MatchingPairs, RichText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block border-t px-5 py-4.5' },
  template: `
    <article class="flex flex-col gap-2.5" [attr.aria-label]="heading()">
      <div class="flex items-center gap-2">
        <strong class="text-sm">{{ heading() }}</strong>
        <span hlmBadge variant="outline" class="rounded-md font-semibold">{{ kindLabel() }}</span>
      </div>

      @let current = item().question;
      <div class="text-[0.9375rem] leading-[1.4375rem]">
        @if (showsDefaultPrompt()) {
          <p>{{ copy.matchingDefaultPrompt }}</p>
        } @else {
          <am-rich-text [document]="current.prompt" />
        }
      </div>

      @switch (current.kind) {
        @case ('SINGLE_CHOICE') {
          <am-choice-options [question]="current" />
        }
        @case ('MULTIPLE_CHOICE') {
          <am-choice-options [question]="current" />
        }
        @case ('TEXT') {
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-muted-foreground text-[0.8125rem]">{{ copy.acceptedAnswers }}</span>
            @for (answer of current.solution.acceptedAnswers; track $index) {
              <span
                class="bg-success/10 text-success-foreground rounded-md px-2 py-0.5 text-xs font-semibold"
                >{{ answer }}</span
              >
            } @empty {
              <span class="text-muted-foreground text-xs">{{ copy.noAcceptedAnswers }}</span>
            }
          </div>
        }
        @case ('GAPS') {
          <am-gap-answers [question]="current" />
        }
        @case ('MATCHING') {
          <am-matching-pairs [question]="current" />
        }
      }

      @if (!explanationIsBlank()) {
        <div class="bg-muted rounded-lg px-3 py-2.5 text-[0.8125rem] leading-[1.1875rem]">
          <strong>{{ copy.explanation }}</strong> ·
          <am-rich-text class="inline" [document]="current.explanation" [inline]="true" />
        </div>
      }
    </article>
  `,
})
export class ReviewQuestion {
  readonly item = input.required<NumberedQuestion>()

  protected readonly copy = TEST_REVIEW_COPY
  protected readonly heading = computed(() => TEST_REVIEW_COPY.question(this.item().number))
  protected readonly kindLabel = computed(() => QUESTION_KIND_LABELS[this.item().question.kind])
  protected readonly explanationIsBlank = computed(() =>
    isBlankDocument(this.item().question.explanation)
  )
  /** The main app shows "Match the pairs" for a matching question without a prompt. */
  protected readonly showsDefaultPrompt = computed(() => {
    const { question } = this.item()
    return question.kind === 'MATCHING' && isBlankDocument(question.prompt)
  })
}
