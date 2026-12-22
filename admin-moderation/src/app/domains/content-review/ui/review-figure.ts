import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideImage, lucideLoaderCircle } from '@ng-icons/lucide'
import { TEST_REVIEW_COPY, type ReviewMediaStatus } from '../model'

/**
 * A content image with its caption (m04, m07): "Loading image…" while the moderation media request
 * runs, "Image unavailable" when it fails, then the image from its object URL. The feature loads
 * the image (`reviewMedia` in `data/`); this component only shows the state.
 */
@Component({
  selector: 'am-review-figure',
  imports: [NgIcon],
  providers: [provideIcons({ lucideImage, lucideLoaderCircle })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './review-figure.html',
})
export class ReviewFigure {
  readonly status = input.required<ReviewMediaStatus>()
  readonly src = input<string | null>(null)
  readonly caption = input('')

  protected readonly copy = TEST_REVIEW_COPY
}
