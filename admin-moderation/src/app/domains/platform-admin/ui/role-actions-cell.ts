import { ChangeDetectionStrategy, Component, input, output } from '@angular/core'
import { HlmButton } from '@spartan-ng/helm/button'
import { PLATFORM_ROLES_COPY } from '../model'

/**
 * Row actions (m17): "Change role…" and "Revoke…". Each button's name adds the user ID, so a
 * screen reader can tell the rows apart; the visible text stays first (WCAG 2.5.3).
 */
@Component({
  selector: 'am-role-actions-cell',
  imports: [HlmButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex items-center justify-end gap-2' },
  templateUrl: './role-actions-cell.html',
})
export class RoleActionsCell {
  readonly userId = input.required<string>()

  readonly changeRole = output()
  readonly revoke = output()

  protected readonly copy = PLATFORM_ROLES_COPY
}
