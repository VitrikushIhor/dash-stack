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
  template: `
    <table hlmTable>
      <caption class="sr-only">
        {{
          copy.gapAnswersCaption
        }}
      </caption>
      <thead hlmTHead>
        <tr hlmTr>
          <th hlmTh scope="col" class="text-muted-foreground text-xs font-semibold">
            {{ copy.gapColumn }}
          </th>
          <th hlmTh scope="col" class="text-muted-foreground text-xs font-semibold">
            {{ copy.modeColumn }}
          </th>
          <th hlmTh scope="col" class="text-muted-foreground text-xs font-semibold">
            {{ copy.gapAnswersColumn }}
          </th>
        </tr>
      </thead>
      <tbody hlmTBody>
        @for (row of rows(); track row.key) {
          <tr hlmTr>
            <td hlmTd>{{ row.number }}</td>
            <td hlmTd>{{ modeLabels[row.mode] }}</td>
            <td hlmTd class="whitespace-normal">
              <span class="flex flex-wrap gap-1.5">
                @for (answer of row.answers; track answer.key) {
                  @if (answer.kind === 'text') {
                    <span
                      class="bg-success/10 text-success-foreground rounded-md px-2 py-0.5 text-xs font-semibold"
                      >{{ answer.text }}</span
                    >
                  } @else if (answer.correct) {
                    <span
                      class="bg-success/10 text-success-foreground rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap"
                      ><am-rich-text [document]="answer.label" [inline]="true" />{{
                        copy.correctOptionSuffix
                      }}</span
                    >
                  } @else {
                    <span class="bg-muted rounded-md px-2 py-0.5 text-xs font-semibold"
                      ><am-rich-text [document]="answer.label" [inline]="true"
                    /></span>
                  }
                } @empty {
                  <span class="text-muted-foreground text-xs">{{ copy.noAcceptedAnswers }}</span>
                }
              </span>
            </td>
          </tr>
        }
      </tbody>
    </table>
  `,
})
export class GapAnswers {
  readonly question = input.required<GapsQuestion>()

  protected readonly copy = TEST_REVIEW_COPY
  protected readonly modeLabels = GAP_MODE_LABELS
  protected readonly rows = computed(() => gapRows(this.question()))
}
