import { ChangeDetectionStrategy, Component } from '@angular/core'
import { PageHeader } from '../../../shared/ui'

/** Placeholder page until its feature card lands. */
@Component({
  selector: 'am-lineage-block',
  imports: [PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<am-page-header eyebrow="Test lineage" title="Lineage block preview" />`,
})
export class LineageBlock {}
