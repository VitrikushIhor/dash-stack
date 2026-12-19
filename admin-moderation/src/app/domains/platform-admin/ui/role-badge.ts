import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { HlmBadge } from '@spartan-ng/helm/badge'
import { PLATFORM_ROLE_LABELS, type PlatformRole } from '../model'

const ROLE_BADGE_CLASSES = {
  PLATFORM_ADMIN: 'bg-primary/10 text-primary',
  SENIOR_MODERATOR: 'bg-success/10 text-success-foreground',
  MODERATOR: 'bg-muted text-foreground',
} as const satisfies Record<PlatformRole, string>

/** Role cell of the roles table (m17): administrator primary, senior success, moderator muted. */
@Component({
  selector: 'am-role-badge',
  imports: [HlmBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span hlmBadge class="rounded-md font-semibold" [class]="toneClass()">{{ label() }}</span>
  `,
})
export class RoleBadge {
  readonly role = input.required<PlatformRole>()

  protected readonly label = computed(() => PLATFORM_ROLE_LABELS[this.role()])
  protected readonly toneClass = computed(() => ROLE_BADGE_CLASSES[this.role()])
}
