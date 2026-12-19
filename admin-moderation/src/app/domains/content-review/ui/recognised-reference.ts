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
  template: `
    <ng-icon
      name="lucideCircleCheck"
      class="text-success-foreground text-base"
      aria-hidden="true"
    />
    <span class="text-muted-foreground">{{ copy.recognised }}</span>
    <span hlmBadge variant="secondary" class="bg-primary/10 text-primary rounded-md">
      {{ kindLabel() }}
    </span>
    <code class="text-foreground font-mono text-xs break-all">{{ reference().id }}</code>
    @if (reference().exerciseId; as exerciseId) {
      <span class="text-muted-foreground">
        · {{ copy.exercise }}
        <code class="text-foreground font-mono text-xs" [attr.title]="exerciseId">{{
          shortExerciseId()
        }}</code>
        {{ copy.willBeHighlighted }}
      </span>
    }
  `,
})
export class RecognisedReference {
  readonly reference = input.required<ContentReference>()

  protected readonly copy = FIND_CONTENT_COPY
  protected readonly kindLabel = computed(() => CONTENT_KIND_LABELS[this.reference().kind])
  protected readonly shortExerciseId = computed(() => headId(this.reference().exerciseId ?? ''))
}
