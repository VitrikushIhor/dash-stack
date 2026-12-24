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
  templateUrl: './choice-options.html',
})
export class ChoiceOptions {
  readonly question = input.required<SingleChoiceQuestion | MultipleChoiceQuestion>()

  protected readonly copy = TEST_REVIEW_COPY
  protected readonly rows = computed(() => choiceRows(this.question()))
  protected readonly isSingle = computed(() => this.question().kind === 'SINGLE_CHOICE')
}
