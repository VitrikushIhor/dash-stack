import { ChangeDetectionStrategy, Component } from '@angular/core'
import { PLATFORM_ROLES_COPY } from '../model'

/** Header of the actions column: named for screen readers, empty on screen as in m17. */
@Component({
  selector: 'am-role-actions-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './role-actions-header.html',
})
export class RoleActionsHeader {
  protected readonly copy = PLATFORM_ROLES_COPY
}
