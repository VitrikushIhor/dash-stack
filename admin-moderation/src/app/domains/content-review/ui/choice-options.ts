import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCheck } from '@ng-icons/lucide'
import {
  TEST_REVIEW_COPY,
  choiceRows,
  type MultipleChoiceQuestion,
  type SingleChoiceQuestion,
} from '../model'
import { RichText } from './rich-text'

/** Single or multiple choice options with the correct ones marked "Correct" (m04). */
@Component({
  selector: 'am-choice-options',
  imports: [NgIcon, RichText],
  providers: [provideIcons({ lucideCheck })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <ul class="flex flex-col gap-1.5">
      @for (row of rows(); track row.key) {
        <li
          class="flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm"
          [class.border-success-foreground]="row.correct"
          [class.bg-success/10]="row.correct"
        >
          <span
            aria-hidden="true"
            class="flex size-4 shrink-0 items-center justify-center border-2"
            [class.rounded-full]="isSingle()"
            [class.rounded-sm]="!isSingle()"
            [class.border-success-foreground]="row.correct"
            [class.text-success-foreground]="row.correct"
          >
            @if (row.correct) {
              <ng-icon name="lucideCheck" class="text-xs" />
            }
          </span>
          <am-rich-text class="min-w-0" [document]="row.label" [inline]="true" />
          @if (row.correct) {
            <span class="text-success-foreground ms-auto text-xs font-semibold">
              {{ copy.correct }}
            </span>
          }
        </li>
      }
    </ul>
  `,
})
export class ChoiceOptions {
  readonly question = input.required<SingleChoiceQuestion | MultipleChoiceQuestion>()

  protected readonly copy = TEST_REVIEW_COPY
  protected readonly rows = computed(() => choiceRows(this.question()))
  protected readonly isSingle = computed(() => this.question().kind === 'SINGLE_CHOICE')
}
