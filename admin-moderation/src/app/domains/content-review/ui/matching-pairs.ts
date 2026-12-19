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
  template: `
    <ul class="flex flex-col gap-1.5">
      @for (row of rows(); track row.key) {
        <li
          class="grid grid-cols-[1fr_1.5rem_1fr] items-center gap-2 rounded-lg border px-3 py-1.5 text-sm"
        >
          <am-rich-text [document]="row.left" [inline]="true" />
          <ng-icon name="lucideChevronRight" class="text-muted-foreground" aria-hidden="true" />
          <strong class="font-semibold">
            <am-rich-text [document]="row.right" [inline]="true" />
          </strong>
        </li>
      }
    </ul>
  `,
})
export class MatchingPairs {
  readonly question = input.required<MatchingQuestion>()

  protected readonly rows = computed(() => matchingRows(this.question()))
}
