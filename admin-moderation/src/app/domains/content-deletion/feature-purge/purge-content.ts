import { ChangeDetectionStrategy, Component } from '@angular/core'
import { PageHeader } from '../../../shared/ui'

/** Placeholder page until its feature card lands. */
@Component({
  selector: 'am-purge-content',
  imports: [PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<am-page-header eyebrow="Cases" title="Permanent deletion" />`,
})
export class PurgeContent {}
