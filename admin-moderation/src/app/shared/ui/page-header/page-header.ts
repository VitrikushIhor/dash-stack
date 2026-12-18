import { ChangeDetectionStrategy, Component, input } from '@angular/core'

/** Page title block (m01, m22): optional section eyebrow, `h1` and description. */
@Component({
  selector: 'am-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col gap-1' },
  template: `
    @if (eyebrow()) {
      <p class="text-muted-foreground text-[0.8125rem] font-medium">{{ eyebrow() }}</p>
    }
    <h1 class="text-[1.625rem] leading-tight font-bold tracking-tight">{{ title() }}</h1>
    @if (description()) {
      <p class="text-muted-foreground max-w-[39rem] text-sm leading-normal">{{ description() }}</p>
    }
  `,
})
export class PageHeader {
  readonly eyebrow = input<string>()
  readonly title = input.required<string>()
  readonly description = input<string>()
}
