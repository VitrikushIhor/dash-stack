import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { RouterLink } from '@angular/router'
import { HlmButton } from '@spartan-ng/helm/button'
import {
  AUDIT_LOG_COPY,
  RESOLVE_CASE_ID_PARAM,
  RESOLVE_CASE_PATH,
  type AuditReason,
} from '../model'

/**
 * Reason (m19): system reasons in grey; "Resolve case…" under it when the row carries a case ID,
 * opening `/cases/resolve?caseId=<id>`.
 */
@Component({
  selector: 'am-audit-reason-cell',
  imports: [RouterLink, HlmButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-w-0 flex-col items-start gap-1 whitespace-normal' },
  templateUrl: './audit-reason-cell.html',
})
export class AuditReasonCell {
  readonly reason = input.required<AuditReason>()
  readonly caseId = input<string | null>(null)

  protected readonly copy = AUDIT_LOG_COPY
  protected readonly resolvePath = RESOLVE_CASE_PATH
  protected readonly resolveQuery = computed(() => ({ [RESOLVE_CASE_ID_PARAM]: this.caseId() }))
}
