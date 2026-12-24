import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { RouterLink } from '@angular/router'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCopy } from '@ng-icons/lucide'
import { HlmBadge } from '@spartan-ng/helm/badge'
import { HlmButton } from '@spartan-ng/helm/button'
import { copyWithToast } from '../../../shared/ui'
import { type AuditTarget } from '../model'
import { shortId, lowerFirst } from './audit-cell.model'

/** Target (m19): kind badge, the short ID (a review link for TEST / TOPIC) and a copy button. */
@Component({
  selector: 'am-audit-target-cell',
  imports: [NgIcon, RouterLink, HlmBadge, HlmButton],
  providers: [provideIcons({ lucideCopy })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-w-0 items-center gap-1.5' },
  templateUrl: './audit-target-cell.html',
})
export class AuditTargetCell {
  readonly target = input.required<AuditTarget>()

  protected readonly shortId = computed(() => shortId(this.target().id))
  protected readonly copyLabel = computed(() => `Copy ${lowerFirst(this.target().idLabel)}`)

  protected copy(): Promise<boolean> {
    const target = this.target()
    return copyWithToast(target.id, `${target.idLabel} copied.`)
  }
}
