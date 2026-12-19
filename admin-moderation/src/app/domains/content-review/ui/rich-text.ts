import { NgTemplateOutlet } from '@angular/common'
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { toRichBlocks, type GapDocument } from '../model'

/**
 * Read-only rich text (logic map §4). Content is structured JSON validated by the Zod allow-list
 * (paragraphs, bold/italic/underline, gaps, bullet and ordered lists), the same set the main app
 * renders with `LearningFormattedLabel` (`strong`, `em`, `u`). Every text reaches the DOM through
 * interpolation; no `innerHTML`, no sanitiser bypass, so markup inside content is shown as text.
 *
 * `inline` renders paragraphs as phrasing content separated by line breaks, like the main app's
 * `LearningFormattedLabel` (option labels, table cells, explanations).
 */
@Component({
  selector: 'am-rich-text',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': 'inline() ? "inline" : "flex flex-col gap-2"' },
  template: `
    @for (block of blocks(); track block.key; let first = $first) {
      @switch (block.kind) {
        @case ('paragraph') {
          @if (inline()) {
            @if (!first) {
              <br />
            }
            <ng-container
              [ngTemplateOutlet]="paragraphTemplate"
              [ngTemplateOutletContext]="{ $implicit: block.paragraph }"
            />
          } @else {
            <p>
              <ng-container
                [ngTemplateOutlet]="paragraphTemplate"
                [ngTemplateOutletContext]="{ $implicit: block.paragraph }"
              />
            </p>
          }
        }
        @case ('list') {
          @if (block.ordered) {
            <ol class="list-decimal ps-6">
              <ng-container
                [ngTemplateOutlet]="itemsTemplate"
                [ngTemplateOutletContext]="{ $implicit: block.items }"
              />
            </ol>
          } @else {
            <ul class="list-disc ps-6">
              <ng-container
                [ngTemplateOutlet]="itemsTemplate"
                [ngTemplateOutletContext]="{ $implicit: block.items }"
              />
            </ul>
          }
        }
      }
    }

    <ng-template #itemsTemplate let-items>
      @for (item of items; track item.key) {
        <li>
          @for (paragraph of item.paragraphs; track paragraph.key) {
            <span class="block">
              <ng-container
                [ngTemplateOutlet]="paragraphTemplate"
                [ngTemplateOutletContext]="{ $implicit: paragraph }"
              />
            </span>
          }
        </li>
      }
    </ng-template>

    <ng-template #paragraphTemplate let-paragraph>
      @for (inline of paragraph.inlines; track inline.key) {
        @if (inline.kind === 'gap') {
          <span
            class="bg-primary/10 text-primary mx-0.5 rounded-md px-2 py-px text-[0.8125rem] font-semibold"
            >{{ inline.label }}</span
          >
        } @else {
          <ng-container
            [ngTemplateOutlet]="markedTemplate"
            [ngTemplateOutletContext]="{ $implicit: inline.text, marks: inline.marks, index: 0 }"
          />
        }
      }
    </ng-template>

    <ng-template #markedTemplate let-text let-marks="marks" let-index="index">
      @switch (marks[index]) {
        @case ('bold') {
          <strong
            ><ng-container
              [ngTemplateOutlet]="markedTemplate"
              [ngTemplateOutletContext]="{ $implicit: text, marks: marks, index: index + 1 }"
          /></strong>
        }
        @case ('italic') {
          <em
            ><ng-container
              [ngTemplateOutlet]="markedTemplate"
              [ngTemplateOutletContext]="{ $implicit: text, marks: marks, index: index + 1 }"
          /></em>
        }
        @case ('underline') {
          <u
            ><ng-container
              [ngTemplateOutlet]="markedTemplate"
              [ngTemplateOutletContext]="{ $implicit: text, marks: marks, index: index + 1 }"
          /></u>
        }
        @default {
          <ng-container>{{ text }}</ng-container>
        }
      }
    </ng-template>
  `,
})
export class RichText {
  /** A plain document or a gap prompt; plain documents are gap documents without gaps. */
  readonly document = input.required<GapDocument>()
  readonly inline = input(false)

  protected readonly blocks = computed(() => toRichBlocks(this.document()))
}
