import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { type AuditWhen } from '../model'
import { WRAP } from './audit-cell.model'

/** "When" (m19): local time plus relative time; the full date and time in the title. */
@Component({
  selector: 'am-audit-when-cell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block whitespace-normal' },
  templateUrl: './audit-when-cell.html',
})
export class AuditWhenCell {
  readonly when = input.required<AuditWhen>()
  protected readonly wrap = WRAP
}
