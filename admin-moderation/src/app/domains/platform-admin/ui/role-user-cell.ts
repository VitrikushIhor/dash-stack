import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { HlmBadge } from '@spartan-ng/helm/badge'
import { CopyId } from '../../../shared/ui'
import { PLATFORM_ROLES_COPY } from '../model'

/** User ID cell (m17): the full ID with copy, and "You" on the signed-in user's own row. */
@Component({
  selector: 'am-role-user-cell',
  imports: [HlmBadge, CopyId],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-w-0 items-center gap-1.5' },
  template: `
    <am-copy-id [value]="userId()" [label]="copy.userIdLabel" display="full" />
    @if (isCurrentUser()) {
      <span hlmBadge variant="outline" class="shrink-0 rounded-md font-semibold">
        {{ copy.you }}
      </span>
    }
  `,
})
export class RoleUserCell {
  readonly userId = input.required<string>()
  readonly isCurrentUser = input(false)

  protected readonly copy = PLATFORM_ROLES_COPY
}
