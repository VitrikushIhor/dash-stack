import { NgTemplateOutlet } from '@angular/common'
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { toRichBlocks, type GapDocument } from '../model'
import { MarkedText } from './marked-text'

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
  imports: [NgTemplateOutlet, MarkedText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': 'inline() ? "inline" : "flex flex-col gap-2"' },
  templateUrl: './rich-text.html',
})
export class RichText {
  /** A plain document or a gap prompt; plain documents are gap documents without gaps. */
  readonly document = input.required<GapDocument>()
  readonly inline = input(false)

  protected readonly blocks = computed(() => toRichBlocks(this.document()))
}
