import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { type AuditDate } from '../model'
import { WRAP } from './audit-cell.model'

/** "Kept until" (`expiresAt`) as a local date. */
@Component({
  selector: 'am-audit-date-cell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block whitespace-normal' },
  templateUrl: './audit-date-cell.html',
})
export class AuditDateCell {
  readonly date = input.required<AuditDate>()
  protected readonly wrap = WRAP
}
