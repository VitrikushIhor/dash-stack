import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCopy } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { copyWithToast } from './copy-feedback'

const SHORT_ID_LENGTH = 8
const ELLIPSIS = '…'

export type CopyIdDisplay = 'short' | 'full'

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1)
}

@Component({
  selector: 'am-copy-id',
  imports: [NgIcon, HlmButton],
  providers: [provideIcons({ lucideCopy })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex max-w-full min-w-0 items-center gap-1.5' },
  template: `
    <code
      class="text-foreground min-w-0 truncate font-mono text-xs font-medium"
      [attr.title]="title()"
    >
      {{ shown() }}
    </code>
    <button
      hlmBtn
      type="button"
      variant="outline"
      size="icon-sm"
      class="text-muted-foreground size-7 shrink-0"
      [attr.aria-label]="'Copy ' + lowerLabel()"
      (click)="copy()"
    >
      <ng-icon name="lucideCopy" class="text-[0.875rem]" aria-hidden="true" />
    </button>
  `,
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
