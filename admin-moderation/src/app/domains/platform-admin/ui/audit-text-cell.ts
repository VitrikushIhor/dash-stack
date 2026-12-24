import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { WRAP } from './audit-cell.model'

/** Plain wrapped text: Action label and "Kept until". */
@Component({
  selector: 'am-audit-text-cell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block whitespace-normal' },
  templateUrl: './audit-text-cell.html',
})
export class AuditTextCell {
  readonly text = input.required<string>()
  protected readonly wrap = WRAP
}
