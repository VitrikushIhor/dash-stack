import { NgTemplateOutlet } from '@angular/common'
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  type TemplateRef,
} from '@angular/core'
import { TOPIC_REVIEW_COPY, toMaterialBlocks, type MaterialDocument } from '../model'
import { MarkedText } from './marked-text'
import { MaterialFigureContext } from './topic-materials.model'

/**
 * Topic materials, read only (logic map §5, m07): headings, paragraphs with bold / italic /
 * underline / links and line breaks, bullet and ordered lists (nested), quotes and figures.
 *
 * - Every text reaches the DOM through interpolation; there is no `innerHTML`.
 * - Links open in a new tab with `rel="noopener noreferrer"`, as in the main app. Only absolute
 *   http(s) URLs become links (`safeLinkHref`); any other target is shown as plain text.
 * - Figures are rendered by the feature through `figureTemplate`, because loading an image is a
 *   data concern (`reviewMedia`) that a `ui/` component must not own.
 */
@Component({
  selector: 'am-topic-materials',
  imports: [NgTemplateOutlet, MarkedText],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './topic-materials.html',
})
export class TopicMaterials {
  readonly document = input.required<MaterialDocument>()
  /** Renders one figure; the feature binds it to the moderation media request. */
  readonly figureTemplate = input.required<TemplateRef<MaterialFigureContext>>()

  protected readonly copy = TOPIC_REVIEW_COPY
  protected readonly blocks = computed(() => toMaterialBlocks(this.document()))
}
