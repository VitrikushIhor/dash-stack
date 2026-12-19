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
  template: `
    <figure class="flex flex-col gap-1.5">
      @switch (status()) {
        @case ('loading') {
          <div
            role="status"
            class="bg-muted text-muted-foreground flex h-30 items-center justify-center gap-2 rounded-lg text-[0.8125rem]"
          >
            <ng-icon name="lucideLoaderCircle" class="animate-spin" aria-hidden="true" />
            {{ copy.loadingImage }}
          </div>
        }
        @case ('unavailable') {
          <div
            class="text-muted-foreground flex h-30 items-center justify-center gap-2 rounded-lg border border-dashed text-[0.8125rem]"
          >
            <ng-icon name="lucideImage" aria-hidden="true" />
            {{ copy.imageUnavailable }}
          </div>
        }
        @case ('ready') {
          <!-- NgOptimizedImage rejects blob: object URLs, which moderation media must use. -->
          <!-- eslint-disable-next-line @angular-eslint/template/prefer-ngsrc -->
          <img class="max-h-96 w-full rounded-lg object-contain" [src]="src()" [alt]="caption()" />
        }
      }
      @if (caption()) {
        <figcaption class="text-muted-foreground text-xs">{{ caption() }}</figcaption>
      }
    </figure>
  `,
})
export class ReviewFigure {
  readonly status = input.required<ReviewMediaStatus>()
  readonly src = input<string | null>(null)
  readonly caption = input('')

  protected readonly copy = TEST_REVIEW_COPY
}
