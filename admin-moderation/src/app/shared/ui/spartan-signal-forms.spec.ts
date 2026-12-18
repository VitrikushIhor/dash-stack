import { ChangeDetectionStrategy, Component, signal } from '@angular/core'
import { FormField, form, maxLength, minLength, required, validate } from '@angular/forms/signals'
import { HlmCheckboxImports } from '@spartan-ng/helm/checkbox'
import { HlmFieldImports } from '@spartan-ng/helm/field'
import { HlmInput } from '@spartan-ng/helm/input'
import { HlmRadioGroupImports } from '@spartan-ng/helm/radio-group'
import { HlmSelectImports } from '@spartan-ng/helm/select'
import { HlmTextarea } from '@spartan-ng/helm/textarea'
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group'
import { render, screen, within } from '@testing-library/angular'
import userEvent from '@testing-library/user-event'

type HostModel = {
  entityId: string
  reason: string
  acknowledge: boolean
  severity: string
  visibility: string
  scope: string
}

@Component({
  selector: 'am-signal-forms-host',
  imports: [
    FormField,
    HlmInput,
    HlmTextarea,
    HlmCheckboxImports,
    HlmFieldImports,
    HlmRadioGroupImports,
    HlmSelectImports,
    HlmToggleGroupImports,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form hlmFieldGroup class="max-w-lg" (submit)="$event.preventDefault()">
      <hlm-field>
        <label hlmFieldLabel for="host-entity-id">Entity ID</label>
        <input hlmInput id="host-entity-id" [formField]="hostForm.entityId" />
        <hlm-field-error>{{ firstMessage(hostForm.entityId().errors()) }}</hlm-field-error>
      </hlm-field>

      <hlm-field>
        <label hlmFieldLabel for="host-reason">Reason</label>
        <textarea hlmTextarea id="host-reason" [formField]="hostForm.reason"></textarea>
        <hlm-field-error>{{ firstMessage(hostForm.reason().errors()) }}</hlm-field-error>
      </hlm-field>

      <hlm-field orientation="horizontal">
        <hlm-checkbox inputId="host-acknowledge" [formField]="hostForm.acknowledge" />
        <label hlmFieldLabel for="host-acknowledge">I understand this is irreversible</label>
        <hlm-field-error>{{ firstMessage(hostForm.acknowledge().errors()) }}</hlm-field-error>
      </hlm-field>

      <hlm-field>
        <span hlmFieldLabel id="host-severity-label">Severity</span>
        <hlm-select [formField]="hostForm.severity" [itemToString]="severityLabel">
          <hlm-select-trigger class="w-48" buttonId="host-severity">
            <hlm-select-value placeholder="Pick severity" />
          </hlm-select-trigger>
          <hlm-select-content>
            <hlm-select-item value="low">Low</hlm-select-item>
            <hlm-select-item value="high">High</hlm-select-item>
          </hlm-select-content>
        </hlm-select>
        <hlm-field-error>{{ firstMessage(hostForm.severity().errors()) }}</hlm-field-error>
      </hlm-field>

      <hlm-field>
        <span hlmFieldLabel>Visibility</span>
        <hlm-radio-group [formField]="hostForm.visibility" aria-label="Visibility">
          <div class="flex items-center gap-2">
            <hlm-radio value="public" inputId="host-radio-public"
              ><hlm-radio-indicator indicator
            /></hlm-radio>
            <label hlmFieldLabel for="host-radio-public">Public</label>
          </div>
          <div class="flex items-center gap-2">
            <hlm-radio value="private" inputId="host-radio-private"
              ><hlm-radio-indicator indicator
            /></hlm-radio>
            <label hlmFieldLabel for="host-radio-private">Private</label>
          </div>
        </hlm-radio-group>
        <hlm-field-error>{{ firstMessage(hostForm.visibility().errors()) }}</hlm-field-error>
      </hlm-field>

      <hlm-field>
        <span hlmFieldLabel>Scope</span>
        <hlm-toggle-group
          type="single"
          variant="outline"
          [formField]="hostForm.scope"
          aria-label="Scope"
        >
          <button hlmToggleGroupItem value="test" aria-label="Test">Test</button>
          <button hlmToggleGroupItem value="topic" aria-label="Topic">Topic</button>
        </hlm-toggle-group>
        <hlm-field-error [forceShow]="hostForm.scope().touched() && hostForm.scope().invalid()">{{
          firstMessage(hostForm.scope().errors())
        }}</hlm-field-error>
      </hlm-field>
    </form>
  `,
})
export class SignalFormsHost {
  readonly model = signal<HostModel>({
    entityId: '',
    reason: '',
    acknowledge: false,
    severity: '',
    visibility: '',
    scope: '',
  })

  readonly hostForm = form(this.model, (path) => {
    required(path.entityId, { message: 'Entity ID is required' })
    maxLength(path.entityId, 128, { message: 'Entity ID is too long' })
    required(path.reason, { message: 'Reason is required' })
    minLength(path.reason, 8, { message: 'Reason must be at least 8 characters' })
    validate(path.acknowledge, ({ value }) =>
      value() ? undefined : { kind: 'acknowledge', message: 'You must acknowledge' }
    )
    required(path.severity, { message: 'Severity is required' })
    required(path.visibility, { message: 'Visibility is required' })
    required(path.scope, { message: 'Scope is required' })
  })

  protected readonly severityLabel = (value: string): string => (value === 'high' ? 'High' : 'Low')

  protected firstMessage(errors: readonly { message?: string }[]): string {
    return errors[0]?.message ?? ''
  }
}

describe('Spartan controls with Signal Forms', () => {
  async function setup() {
    const user = userEvent.setup()
    const view = await render(SignalFormsHost)
    return { user, ...view, component: view.fixture.componentInstance }
  }

  describe('hlmInput', () => {
    it('writes typed text to the model', async () => {
      const { user, component } = await setup()
      await user.type(screen.getByRole('textbox', { name: 'Entity ID' }), 'topic-1')
      expect(component.model().entityId).toBe('topic-1')
    })

    it('shows model changes in the input', async () => {
      const { component, fixture } = await setup()
      component.model.update((model) => ({ ...model, entityId: 'from-model' }))
      await fixture.whenStable()
      expect(screen.getByRole('textbox', { name: 'Entity ID' })).toHaveValue('from-model')
    })

    it('shows the required message through hlmFieldError after blur', async () => {
      const { user } = await setup()
      const input = screen.getByRole('textbox', { name: 'Entity ID' })
      await user.click(input)
      await user.tab()
      expect(screen.getByText('Entity ID is required')).toBeVisible()
      expect(input).toHaveAttribute('aria-invalid', 'true')
    })

    it('hides the message once the value is valid', async () => {
      const { user } = await setup()
      const input = screen.getByRole('textbox', { name: 'Entity ID' })
      await user.click(input)
      await user.tab()
      await user.type(input, 'x')
      expect(screen.queryByText('Entity ID is required')).toBeNull()
    })
  })

  describe('hlmTextarea', () => {
    it('writes typed text to the model and reports minlength through hlmFieldError', async () => {
      const { user, component } = await setup()
      const textarea = screen.getByRole('textbox', { name: 'Reason' })
      await user.type(textarea, 'short')
      await user.tab()
      expect(component.model().reason).toBe('short')
      expect(screen.getByText('Reason must be at least 8 characters')).toBeVisible()
    })
  })

  describe('hlm-checkbox', () => {
    it('writes the checked state to the model', async () => {
      const { user, component } = await setup()
      await user.click(screen.getByRole('checkbox', { name: 'I understand this is irreversible' }))
      expect(component.model().acknowledge).toBe(true)
    })

    it('shows model changes in the checkbox', async () => {
      const { component, fixture } = await setup()
      component.model.update((model) => ({ ...model, acknowledge: true }))
      await fixture.whenStable()
      expect(
        screen.getByRole('checkbox', { name: 'I understand this is irreversible' })
      ).toBeChecked()
    })

    it('shows the acknowledge message after the control is touched', async () => {
      const { user } = await setup()
      const checkbox = screen.getByRole('checkbox', { name: 'I understand this is irreversible' })
      await user.click(checkbox)
      await user.click(checkbox)
      await user.tab()
      expect(screen.getByText('You must acknowledge')).toBeVisible()
    })
  })

  describe('hlm-select', () => {
    it('writes the chosen option to the model', async () => {
      const { user, component } = await setup()
      await user.click(screen.getByRole('combobox'))
      await user.click(await screen.findByRole('option', { name: 'High' }))
      expect(component.model().severity).toBe('high')
    })

    it('shows model changes in the trigger', async () => {
      const { component, fixture } = await setup()
      component.model.update((model) => ({ ...model, severity: 'low' }))
      await fixture.whenStable()
      expect(within(screen.getByRole('combobox')).getByText('Low')).toBeVisible()
    })
  })

  describe('hlm-radio-group', () => {
    it('writes the chosen radio to the model', async () => {
      const { user, component } = await setup()
      await user.click(screen.getByRole('radio', { name: 'Private' }))
      expect(component.model().visibility).toBe('private')
    })

    it('shows model changes in the radios', async () => {
      const { component, fixture } = await setup()
      component.model.update((model) => ({ ...model, visibility: 'public' }))
      await fixture.whenStable()
      expect(screen.getByRole('radio', { name: 'Public' })).toBeChecked()
    })
  })

  describe('hlm-toggle-group', () => {
    it('writes the pressed item to the model', async () => {
      const { user, component } = await setup()
      await user.click(screen.getByRole('button', { name: 'Topic' }))
      expect(component.model().scope).toBe('topic')
    })

    it('shows the required message after focus leaves the group', async () => {
      const { user } = await setup()
      await user.click(screen.getByRole('button', { name: 'Topic' }))
      await user.click(screen.getByRole('button', { name: 'Topic' }))
      await user.tab()
      expect(screen.getByText('Scope is required')).toBeVisible()
    })

    it('shows model changes as the pressed item', async () => {
      const { component, fixture } = await setup()
      component.model.update((model) => ({ ...model, scope: 'test' }))
      await fixture.whenStable()
      expect(screen.getByRole('button', { name: 'Test' })).toHaveAttribute('aria-pressed', 'true')
    })
  })
  describe('validation through hlmFieldError', () => {
    it('shows every message once the whole form is touched', async () => {
      const { component, fixture } = await setup()
      component.hostForm().markAsTouched()
      await fixture.whenStable()
      const alerts = screen.getAllByRole('alert').map((alert) => alert.textContent?.trim())
      expect(alerts).toEqual([
        'Entity ID is required',
        'Reason is required',
        'You must acknowledge',
        'Severity is required',
        'Visibility is required',
        'Scope is required',
      ])
    })

    it('hides every message while the form is untouched', async () => {
      await setup()
      expect(screen.queryAllByRole('alert').filter((alert) => !alert.hidden)).toEqual([])
    })
  })
})
