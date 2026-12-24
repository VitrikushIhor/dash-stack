import { NgTemplateOutlet } from '@angular/common'
import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { type InlineMark } from '../model'

/**
 * Wraps text in its inline marks (bold, italic, underline), outermost mark first. Rich text and
 * topic materials share this set. Text reaches the DOM by interpolation only.
 */
@Component({
  selector: 'am-marked-text',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './marked-text.html',
})
export class MarkedText {
  readonly text = input.required<string>()
  readonly marks = input.required<readonly InlineMark[]>()
}
