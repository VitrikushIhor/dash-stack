import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideUser } from '@ng-icons/lucide'
import { AUDIT_LOG_COPY, type AuditActor } from '../model'
import { shortId } from './audit-cell.model'

/** Actor (m19): "User d4c8a1f0…" with the full ID in the title, or "System (bootstrap)" in grey. */
@Component({
  selector: 'am-audit-actor-cell',
  imports: [NgIcon],
  providers: [provideIcons({ lucideUser })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-w-0 items-center gap-1.5 whitespace-normal' },
  templateUrl: './audit-actor-cell.html',
})
export class AuditActorCell {
  readonly actor = input.required<AuditActor>()

  protected readonly copy = AUDIT_LOG_COPY
  protected readonly userId = computed(() => {
    const actor = this.actor()
    return actor.kind === 'user' ? actor.userId : ''
  })
  protected readonly shortUserId = computed(() => shortId(this.userId()))
  protected readonly label = computed(() => {
    const actor = this.actor()
    if (actor.kind === 'system') return actor.label
    return actor.kind === 'other' ? actor.key : actor.userId
  })
}
