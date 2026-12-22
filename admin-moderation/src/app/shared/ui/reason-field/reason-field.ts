import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { type FieldTree, FormField } from '@angular/forms/signals'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCircleAlert } from '@ng-icons/lucide'
import { HlmFieldImports } from '@spartan-ng/helm/field'
import { HlmTextarea } from '@spartan-ng/helm/textarea'
import { reasonRules } from '../../util'

let nextReasonFieldId = 0

@Component({
  selector: 'am-reason-field',
  imports: [FormField, NgIcon, HlmFieldImports, HlmTextarea],
  providers: [provideIcons({ lucideCircleAlert })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './reason-field.html',
})
export class ReasonField {
  /** Signal Forms field for the reason; give it the shared `validateReason` rule. */
  readonly field = input.required<FieldTree<string>>()
  readonly label = input('Reason')
  readonly hint = input<string>()
  readonly placeholder = input('Why is this action needed?')
  /** Adds a muted "(optional)" after the label (Find content, m01). */
  readonly optional = input(false)

  protected readonly inputId = `am-reason-field-${nextReasonFieldId++}`
  protected readonly maxLength = reasonRules.maxLength

  protected readonly length = computed(() => this.field()().value().length)
  protected readonly showError = computed(() => {
    const state = this.field()()
    return state.touched() && state.invalid()
  })
  protected readonly message = computed(() => this.field()().errors()[0]?.message ?? '')
}
