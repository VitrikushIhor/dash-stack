import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCopy } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { copyWithToast } from './copy-feedback'
import { SHORT_ID_LENGTH, ELLIPSIS, CopyIdDisplay, lowerFirst } from './copy-id.model'

@Component({
  selector: 'am-copy-id',
  imports: [NgIcon, HlmButton],
  providers: [provideIcons({ lucideCopy })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex max-w-full min-w-0 items-center gap-1.5' },
  templateUrl: './copy-id.html',
})
export class CopyId {
  readonly value = input.required<string>()
  /** What the ID is, as written in a sentence start: "Test ID", "Case ID". */
  readonly label = input.required<string>()
  readonly display = input<CopyIdDisplay>('short')

  protected readonly lowerLabel = computed(() => lowerFirst(this.label()))

  protected readonly shown = computed(() => {
    const value = this.value()
    return this.display() === 'short' && value.length > SHORT_ID_LENGTH
      ? value.slice(0, SHORT_ID_LENGTH) + ELLIPSIS
      : value
  })

  protected readonly title = computed(() => (this.shown() === this.value() ? null : this.value()))

  protected copy(): Promise<boolean> {
    return copyWithToast(this.value(), `${this.label()} copied.`)
  }
}
