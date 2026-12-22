import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideChevronRight } from '@ng-icons/lucide'
import { matchingRows, type MatchingQuestion } from '../model'
import { RichText } from './rich-text'

/** The correct matching pairs "left → right" (m04). */
@Component({
  selector: 'am-matching-pairs',
  imports: [NgIcon, RichText],
  providers: [provideIcons({ lucideChevronRight })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './matching-pairs.html',
})
export class MatchingPairs {
  readonly question = input.required<MatchingQuestion>()

  protected readonly rows = computed(() => matchingRows(this.question()))
}
