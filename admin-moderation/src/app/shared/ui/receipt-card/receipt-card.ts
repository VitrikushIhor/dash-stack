import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCircleCheck, lucideCopy, lucideInfo } from '@ng-icons/lucide'
import { HlmBadge } from '@spartan-ng/helm/badge'
import { HlmButton } from '@spartan-ng/helm/button'
import { HlmCardImports } from '@spartan-ng/helm/card'
import { CopyId, copyWithToast } from '../copy-id'

export type ReceiptRow = {
  label: string
  value: string | number
  /** Render the value as a full, copyable ID; the label names it ("Case ID"). */
  isId?: boolean
  /** Name for the copy button and toast when the label is not one, e.g. "Lineage ID". */
  idLabel?: string
  /** Muted line under the value, e.g. the note to keep the case ID. */
  note?: string
  /** Shows the value larger, e.g. the Case ID after a block (design README §9). */
  isProminent?: boolean
  /** Shows the value as a success badge, e.g. the case state "Closed" (m14). */
  isBadge?: boolean
  /** Neutral badge before the value, e.g. the target kind "Topic" before its ID (m16). */
  tag?: string
}

/** `success` (check, success colour) or `neutral` (info, foreground), e.g. "No change" (m18). */
export type ReceiptTone = 'success' | 'neutral'

export function formatReceiptDetails(title: string, rows: readonly ReceiptRow[]): string {
  return [
    title,
    ...rows.map((row) => `${row.label}: ${row.tag ? `${row.tag} ` : ''}${row.value}`),
  ].join('\n')
}

/**
 * Success receipt (§9): `role="status"` heading, key/value rows from the response, then the
 * projected actions and "Copy details" last.
 */
@Component({
  selector: 'am-receipt-card',
  imports: [NgIcon, HlmBadge, HlmButton, HlmCardImports, CopyId],
  providers: [provideIcons({ lucideCircleCheck, lucideCopy, lucideInfo })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <section hlmCard class="gap-3 px-6">
      <div role="status" class="flex items-center gap-2.5">
        @if (tone() === 'neutral') {
          <ng-icon name="lucideInfo" class="text-foreground shrink-0 text-xl" aria-hidden="true" />
        } @else {
          <ng-icon
            name="lucideCircleCheck"
            class="text-success-foreground shrink-0 text-xl"
            aria-hidden="true"
          />
        }
        <h2
          class="text-success-foreground data-neutral:text-foreground text-[1.0625rem] font-semibold"
          [attr.data-neutral]="tone() === 'neutral' || null"
        >
          {{ title() }}
        </h2>
      </div>
      <dl>
        @for (row of rows(); track row.label) {
          <div class="border-border grid grid-cols-[180px_minmax(0,1fr)] gap-3 border-t py-2">
            <dt class="text-muted-foreground text-[0.8125rem]">{{ row.label }}</dt>
            <dd
              class="data-prominent:[&_code]:text-sm data-prominent:[&_code]:font-semibold min-w-0 text-sm"
              [attr.data-prominent]="row.isProminent || null"
            >
              @if (row.tag) {
                <span hlmBadge variant="secondary" class="me-2 rounded-md font-semibold">
                  {{ row.tag }}
                </span>
              }
              @if (row.isId) {
                <am-copy-id
                  [value]="'' + row.value"
                  [label]="row.idLabel ?? row.label"
                  display="full"
                />
              } @else if (row.isBadge) {
                <span
                  hlmBadge
                  class="bg-success/10 text-success-foreground rounded-md font-semibold"
                >
                  {{ row.value }}
                </span>
              } @else {
                {{ row.value }}
              }
              @if (row.note) {
                <p class="text-muted-foreground mt-1 text-[0.8125rem]">{{ row.note }}</p>
              }
            </dd>
          </div>
        }
      </dl>
      <div class="flex flex-wrap gap-2">
        <ng-content />
        <button hlmBtn type="button" variant="outline" size="sm" (click)="copyDetails()">
          <ng-icon name="lucideCopy" aria-hidden="true" />
          Copy details
        </button>
      </div>
    </section>
  `,
})
export class ReceiptCard {
  readonly title = input.required<string>()
  readonly rows = input.required<readonly ReceiptRow[]>()
  readonly tone = input<ReceiptTone>('success')

  private readonly details = computed(() => formatReceiptDetails(this.title(), this.rows()))

  protected copyDetails(): Promise<boolean> {
    return copyWithToast(this.details())
  }
}
