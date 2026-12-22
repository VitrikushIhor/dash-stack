import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { HlmTableImports } from '@spartan-ng/helm/table'
import { GAP_MODE_LABELS, TEST_REVIEW_COPY, gapRows, type GapsQuestion } from '../model'
import { RichText } from './rich-text'

/**
 * "Fill in the gaps" answers (m04): one row per numbered gap with its mode, the accepted answers of
 * a typed gap, or the options of a select gap with the correct one marked "· correct".
 */
@Component({
  selector: 'am-gap-answers',
  imports: [HlmTableImports, RichText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block overflow-x-auto rounded-xl border bg-card' },
  templateUrl: './gap-answers.html',
})
export class GapAnswers {
  readonly question = input.required<GapsQuestion>()

  protected readonly copy = TEST_REVIEW_COPY
  protected readonly modeLabels = GAP_MODE_LABELS
  protected readonly rows = computed(() => gapRows(this.question()))
}
