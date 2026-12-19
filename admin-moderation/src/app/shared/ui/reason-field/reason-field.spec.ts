import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core'
import { disabled, form } from '@angular/forms/signals'
import { render, screen } from '@testing-library/angular'
import userEvent from '@testing-library/user-event'
import { reasonRules, validateReason } from '../../util'
import { ReasonField } from './reason-field'

const HINT = 'Shown in the audit log. 8–500 characters.'

@Component({
  selector: 'am-reason-field-host',
  imports: [ReasonField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<am-reason-field
    [field]="reasonForm.reason"
    [hint]="hint()"
    [optional]="optional()"
  />`,
})
class ReasonFieldHost {
  readonly hint = input<string>()
  readonly optional = input(false)
  readonly locked = signal(false)
  readonly model = signal({ reason: '' })
  readonly reasonForm = form(this.model, (path) => {
    validateReason(path.reason)
    disabled(path.reason, () => this.locked())
  })
}

describe('ReasonField', () => {
  async function setup(inputs: { hint?: string; optional?: boolean } = {}) {
    const user = userEvent.setup()
    const view = await render(ReasonFieldHost, { inputs })
    return { user, ...view, host: view.fixture.componentInstance }
  }

  describe('idle', () => {
    it('should label the textarea Reason with the default placeholder', async () => {
      await setup()
      expect(screen.getByRole('textbox', { name: 'Reason' })).toHaveAttribute(
        'placeholder',
        'Why is this action needed?'
      )
    })

    it('should mark an optional reason in its label', async () => {
      await setup({ optional: true })
      expect(screen.getByRole('textbox', { name: 'Reason (optional)' })).toBeInTheDocument()
    })

    it('should show the hint and an empty counter', async () => {
      await setup({ hint: HINT })
      expect(screen.getByText(HINT)).toBeVisible()
      expect(screen.getByText('0 / 500')).toBeVisible()
    })
  })

  describe('typing', () => {
    it('should write to the model and update the counter', async () => {
      const { user, host } = await setup()
      const reason = 'Copied exam material distributed without permission (ticket 2291).'
      await user.type(screen.getByRole('textbox', { name: 'Reason' }), reason)
      expect(host.model().reason).toBe(reason)
      expect(screen.getByText(`${reason.length} / 500`)).toBeVisible()
    })
  })

  describe('invalid', () => {
    it('should show the shared reason message under the field after blur and hide the hint', async () => {
      const { user } = await setup({ hint: HINT })
      const textarea = screen.getByRole('textbox', { name: 'Reason' })
      await user.type(textarea, 'check')
      await user.tab()
      expect(screen.getByRole('alert')).toHaveTextContent(reasonRules.message)
      expect(textarea).toHaveAttribute('aria-invalid', 'true')
      expect(screen.queryByText(HINT)).toBeNull()
    })

    it('should not show the message before the field is touched', async () => {
      await setup()
      expect(screen.queryByText(reasonRules.message)).toBeNull()
    })

    it('should hide the message once the reason is long enough', async () => {
      const { user } = await setup()
      const textarea = screen.getByRole('textbox', { name: 'Reason' })
      await user.type(textarea, 'check')
      await user.tab()
      await user.type(textarea, ' again')
      expect(screen.queryByText(reasonRules.message)).toBeNull()
    })
  })

  describe('locked', () => {
    it('should disable the textarea while the form is locked', async () => {
      const { host, fixture } = await setup()
      host.locked.set(true)
      await fixture.whenStable()
      expect(screen.getByRole('textbox', { name: 'Reason' })).toBeDisabled()
    })
  })
})
