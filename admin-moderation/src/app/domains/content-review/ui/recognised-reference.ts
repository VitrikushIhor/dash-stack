import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCircleCheck } from '@ng-icons/lucide'
import { HlmBadge } from '@spartan-ng/helm/badge'
import { CONTENT_KIND_LABELS, FIND_CONTENT_COPY, type ContentReference } from '../model'
import { headId } from './short-id'

/** "Recognised: Topic <id> · exercise <id…> will be highlighted" under the link field (m02, m03). */
@Component({
  selector: 'am-recognised-reference',
  imports: [NgIcon, HlmBadge],
  providers: [provideIcons({ lucideCircleCheck })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem]' },
  templateUrl: './recognised-reference.html',
})
export class RecognisedReference {
  readonly reference = input.required<ContentReference>()

  protected readonly copy = FIND_CONTENT_COPY
  protected readonly kindLabel = computed(() => CONTENT_KIND_LABELS[this.reference().kind])
  protected readonly shortExerciseId = computed(() => headId(this.reference().exerciseId ?? ''))
}
