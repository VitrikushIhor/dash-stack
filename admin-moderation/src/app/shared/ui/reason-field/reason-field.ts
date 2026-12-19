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
  template: `
    <hlm-field class="gap-1.5 data-[matches-spartan-invalid=true]:text-foreground">
      <label hlmFieldLabel [for]="inputId">
        {{ label() }}
        @if (optional()) {
          <span class="text-muted-foreground font-normal">(optional)</span>
        }
      </label>
      <textarea
        hlmTextarea
        rows="3"
        class="min-h-20 resize-y"
        [id]="inputId"
        [placeholder]="placeholder()"
        [formField]="field()"
      ></textarea>
      <div class="flex items-start justify-between gap-3">
        @if (hint() && !showError()) {
          <p hlmFieldDescription class="text-[0.8125rem] leading-[1.125rem]">{{ hint() }}</p>
        }
        <hlm-field-error
          class="flex items-center gap-1.5 text-[0.8125rem]"
          [forceShow]="showError()"
        >
          <ng-icon name="lucideCircleAlert" class="shrink-0 text-sm" aria-hidden="true" />
          {{ message() }}
        </hlm-field-error>
        <span class="text-muted-foreground ms-auto text-xs whitespace-nowrap">
          {{ length() }} / {{ maxLength }}
        </span>
      </div>
    </hlm-field>
  `,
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
