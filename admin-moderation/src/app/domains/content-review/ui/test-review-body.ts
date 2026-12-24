import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import {
  TEST_REVIEW_COPY,
  isBlankDocument,
  numberGroups,
  questionCount,
  type TestContent,
} from '../model'
import { ReviewQuestion } from './review-question'
import { RichText } from './rich-text'

/**
 * The published test, read only (m04): description and question count, then each group with its
 * title, instruction and shared text, followed by its questions numbered across the test. Topic
 * exercises reuse it unframed.
 */
@Component({
  selector: 'am-test-review-body',
  imports: [ReviewQuestion, RichText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './test-review-body.html',
})
export class TestReviewBody {
  readonly content = input.required<TestContent>()
  /**
   * `false` inside a topic exercise (m06): no card border and no region name, because the
   * accordion panel around it is already the labelled container.
   */
  readonly framed = input(true)

  protected readonly copy = TEST_REVIEW_COPY
  protected readonly groups = computed(() => numberGroups(this.content()))
  protected readonly summary = computed(() =>
    TEST_REVIEW_COPY.questionSummary(questionCount(this.content()), this.content().groups.length)
  )
  protected readonly isBlank = isBlankDocument
}
