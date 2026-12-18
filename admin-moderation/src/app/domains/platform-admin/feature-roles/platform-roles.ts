import { ChangeDetectionStrategy, Component } from '@angular/core'
import { PageHeader } from '../../../shared/ui'

/** Placeholder page until its feature card lands. */
@Component({
  selector: 'am-platform-roles',
  imports: [PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<am-page-header eyebrow="Administration" title="Platform roles" />`,
})
export class PlatformRoles {}
