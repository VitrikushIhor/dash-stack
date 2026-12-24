import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { HlmBadge } from '@spartan-ng/helm/badge'
import { PLATFORM_ROLE_LABELS, type PlatformRole } from '../model'
import { ROLE_BADGE_CLASSES } from './role-badge.model'

/** Role cell of the roles table (m17): administrator primary, senior success, moderator muted. */
@Component({
  selector: 'am-role-badge',
  imports: [HlmBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './role-badge.html',
})
export class RoleBadge {
  readonly role = input.required<PlatformRole>()

  protected readonly label = computed(() => PLATFORM_ROLE_LABELS[this.role()])
  protected readonly toneClass = computed(() => ROLE_BADGE_CLASSES[this.role()])
}
