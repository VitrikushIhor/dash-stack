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
  templateUrl: './review-question.html',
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
