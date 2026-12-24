import { ChangeDetectionStrategy, Component, input } from '@angular/core'

/** Page title block (m01, m22): optional section eyebrow, `h1` and description. */
@Component({
  selector: 'am-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-1' },
  templateUrl: './page-header.html',
})
export class PageHeader {
  readonly eyebrow = input<string>()
  readonly title = input.required<string>()
  readonly description = input<string>()
}
