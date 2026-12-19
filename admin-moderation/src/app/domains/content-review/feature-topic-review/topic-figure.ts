import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { reviewMedia } from '../data'
import { ReviewFigure } from '../ui'

/**
 * One materials figure (m07). It sends one moderation media request
 * (`POST /api/learning/media/:assetId/review/topics/:topicId`) with the reason the review was
 * opened with, and shows the loading, unavailable or loaded state. The page wraps it in
 * `@defer (on viewport)`, so a topic with many figures stays under the moderation media rate limit.
 */
@Component({
  selector: 'am-topic-figure',
  imports: [ReviewFigure],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `<am-review-figure
    [status]="media.status()"
    [src]="media.src()"
    [caption]="caption()"
  />`,
})
export class TopicFigure {
  readonly topicId = input.required<string>()
  readonly assetId = input.required<string>()
  readonly caption = input('')
  readonly reason = input<string | null>(null)

  protected readonly media = reviewMedia(() => ({
    assetId: this.assetId(),
    topicId: this.topicId(),
    reason: this.reason(),
  }))
}
