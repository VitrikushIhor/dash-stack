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
  template: `
    <button
      hlmBtn
      type="button"
      variant="outline"
      size="sm"
      [attr.aria-label]="copy.changeRoleFor(userId())"
      (click)="changeRole.emit()"
    >
      {{ copy.changeRole }}
    </button>
    <button
      hlmBtn
      type="button"
      variant="outline"
      size="sm"
      class="border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive"
      [attr.aria-label]="copy.revokeFor(userId())"
      (click)="revoke.emit()"
    >
      {{ copy.revoke }}
    </button>
  `,
})
export class RoleActionsCell {
  readonly userId = input.required<string>()

  readonly changeRole = output()
  readonly revoke = output()

  protected readonly copy = PLATFORM_ROLES_COPY
}

/** Header of the actions column: named for screen readers, empty on screen as in m17. */
@Component({
  selector: 'am-role-actions-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="sr-only">{{ copy.actionsColumn }}</span>`,
})
export class RoleActionsHeader {
  protected readonly copy = PLATFORM_ROLES_COPY
}
