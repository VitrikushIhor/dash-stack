import { ChangeDetectionStrategy, Component } from '@angular/core'
import { PageHeader } from '../../../shared/ui'

/** Placeholder page until its feature card lands. */
@Component({
  selector: 'am-topic-review',
  imports: [PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<am-page-header eyebrow="Topic review · read only" title="Topic review" />`,
})
export class TopicReview {}
