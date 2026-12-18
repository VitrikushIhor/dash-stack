import { ChangeDetectionStrategy, Component } from '@angular/core'
import { PageHeader } from '../../../shared/ui'

/** Placeholder page until its feature card lands. */
@Component({
  selector: 'am-resolve-case',
  imports: [PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<am-page-header eyebrow="Cases" title="Resolve case" />`,
})
export class ResolveCase {}
