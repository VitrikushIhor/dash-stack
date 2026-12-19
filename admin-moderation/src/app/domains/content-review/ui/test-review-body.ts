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
  template: `
    <section
      class="text-card-foreground overflow-hidden"
      [class]="framed() ? 'bg-card rounded-[0.875rem] border' : ''"
      [attr.aria-label]="framed() ? copy.contentLabel : null"
    >
      <dl class="grid gap-4 border-b px-5 py-4.5 sm:grid-cols-2">
        <div>
          <dt class="text-muted-foreground text-xs">{{ copy.description }}</dt>
          <dd class="text-sm">{{ content().description }}</dd>
        </div>
        <div>
          <dt class="text-muted-foreground text-xs">{{ copy.questions }}</dt>
          <dd class="text-sm">{{ summary() }}</dd>
        </div>
      </dl>

      @for (entry of groups(); track entry.group.groupId; let first = $first) {
        @if (!first) {
          <div class="bg-muted/40 h-2 border-t" aria-hidden="true"></div>
        }
        <div class="flex flex-col gap-2 px-5 py-4.5" [class.border-t]="!first">
          @let groupTitle = copy.groupTitle(entry.number, entry.group.title);
          <!-- Inside a topic exercise (an h2) the parts are one level lower. -->
          @if (framed()) {
            <h2 class="text-[1.0625rem] font-semibold">{{ groupTitle }}</h2>
          } @else {
            <h3 class="text-[1.0625rem] font-semibold">{{ groupTitle }}</h3>
          }
          @if (!isBlank(entry.group.instruction)) {
            <am-rich-text class="text-sm" [document]="entry.group.instruction" />
          }
          @if (!isBlank(entry.group.material)) {
            <am-rich-text
              class="bg-muted rounded-lg px-3.5 py-3 text-sm leading-[1.375rem]"
              [document]="entry.group.material"
            />
          }
        </div>
        @for (item of entry.questions; track item.question.questionId) {
          <am-review-question [item]="item" />
        }
      }
    </section>
  `,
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
