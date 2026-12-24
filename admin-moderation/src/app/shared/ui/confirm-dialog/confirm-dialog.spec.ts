import { ChangeDetectionStrategy, Component, input, model, signal } from '@angular/core'
import { render, screen, waitFor } from '@testing-library/angular'
import userEvent from '@testing-library/user-event'
import { ConfirmDialog } from './confirm-dialog'
import { type ConfirmDialogVariant } from './confirm-dialog.model'

const TITLE = 'Block this lineage?'
const DESCRIPTION =
  '48 tests will be blocked for everyone, including their authors. Learners lose access immediately. Authors see a blocked notice, not the content.'

type HostInputs = {
  submitting?: boolean
  confirmDisabled?: boolean
  confirmLabel?: string
  cancelLabel?: string
  variant?: ConfirmDialogVariant
}

@Component({
  selector: 'am-confirm-dialog-host',
  imports: [ConfirmDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" (click)="open.set(true)">Open dialog</button>
    <am-confirm-dialog
      [(open)]="open"
      [title]="title"
      [description]="description"
      [confirmLabel]="confirmLabel()"
      submittingLabel="Blocking..."
      [cancelLabel]="cancelLabel()"
      [variant]="variant()"
      [confirmDisabled]="confirmDisabled()"
      [submitting]="submitting()"
      (confirmed)="confirmCount.set(confirmCount() + 1)"
    >
      <p amConfirmDialogAlert>The lineage changed.</p>
      <label>Reason <textarea></textarea></label>
    </am-confirm-dialog>
  `,
})
class ConfirmDialogHost {
  readonly open = model(false)
  readonly submitting = input(false)
  readonly confirmDisabled = input(false)
  readonly confirmLabel = input<string | undefined>('Block lineage')
  readonly cancelLabel = input('Cancel')
  readonly variant = input<ConfirmDialogVariant>('destructive')
  readonly confirmCount = signal(0)
  protected readonly title = TITLE
  protected readonly description = DESCRIPTION
}

describe('ConfirmDialog', () => {
  async function setup(inputs: HostInputs & { open?: boolean } = {}) {
    const user = userEvent.setup()
    const view = await render(ConfirmDialogHost, { inputs: { open: true, ...inputs } })
    await view.fixture.whenStable()
    const dialog = await screen.findByRole('alertdialog', { name: TITLE })
    return { user, dialog, ...view, host: view.fixture.componentInstance }
  }

  describe('idle', () => {
    it('should render an alert dialog named by its title with the description and projected content', async () => {
      const { dialog } = await setup()
      expect(dialog).toHaveAttribute('aria-modal', 'true')
      expect(screen.getByText(DESCRIPTION)).toBeVisible()
      expect(screen.getByText('The lineage changed.')).toBeVisible()
      expect(screen.getByRole('textbox', { name: 'Reason' })).toBeVisible()
    })

    it('should put Cancel before the confirm button and focus it first', async () => {
      await setup()
      const buttons = screen
        .getAllByRole('button')
        .filter((button) => button.closest('[role=alertdialog]'))
      expect(buttons.map((button) => button.textContent?.trim())).toEqual([
        'Cancel',
        'Block lineage',
      ])
      await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus())
    })

    it('should emit confirmed when the confirm button is clicked', async () => {
      const { user, host } = await setup()
      await user.click(screen.getByRole('button', { name: 'Block lineage' }))
      expect(host.confirmCount()).toBe(1)
    })

    it('should close and report the closed state when Cancel is clicked', async () => {
      const { user, host } = await setup()
      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      expect(host.open()).toBe(false)
      expect(host.confirmCount()).toBe(0)
    })

    it('should close on Escape', async () => {
      const { user, host } = await setup()
      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      expect(host.open()).toBe(false)
    })
  })

  describe('variants', () => {
    it('should style the confirm button as destructive', async () => {
      await setup({ variant: 'destructive' })
      expect(screen.getByRole('button', { name: 'Block lineage' })).toHaveClass('bg-destructive')
    })

    it('should style the confirm button as primary by default', async () => {
      await setup({ variant: 'default' })
      expect(screen.getByRole('button', { name: 'Block lineage' })).toHaveClass('bg-primary')
    })

    it('should show only the close button when there is nothing to confirm', async () => {
      await setup({ confirmLabel: undefined, cancelLabel: 'Close' })
      expect(screen.getByRole('button', { name: 'Close' })).toBeVisible()
      expect(screen.queryByRole('button', { name: 'Block lineage' })).toBeNull()
    })
  })

  describe('confirm disabled', () => {
    it('should disable the confirm button and ignore clicks', async () => {
      const { user, host } = await setup({ confirmDisabled: true })
      const confirm = screen.getByRole('button', { name: 'Block lineage' })
      expect(confirm).toBeDisabled()
      await user.click(confirm)
      expect(host.confirmCount()).toBe(0)
    })
  })

  describe('submitting', () => {
    it('should mark the confirm button busy, show the submitting label and ignore clicks', async () => {
      const { user, host } = await setup({ submitting: true })
      const confirm = screen.getByRole('button', { name: 'Blocking...' })
      expect(confirm).toHaveAttribute('aria-busy', 'true')
      expect(confirm).toHaveAttribute('aria-disabled', 'true')
      await user.click(confirm)
      expect(host.confirmCount()).toBe(0)
    })

    it('should disable Cancel', async () => {
      await setup({ submitting: true })
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    })

    it('should stay open on Escape', async () => {
      const { user, host, fixture } = await setup({ submitting: true })
      await user.keyboard('{Escape}')
      await fixture.whenStable()
      expect(screen.getByRole('alertdialog', { name: TITLE })).toBeInTheDocument()
      expect(host.open()).toBe(true)
    })
  })

  describe('focus return', () => {
    async function openFromTrigger() {
      const user = userEvent.setup()
      await render(ConfirmDialogHost, { inputs: { open: false } })
      const trigger = screen.getByRole('button', { name: 'Open dialog' })
      await user.click(trigger)
      await screen.findByRole('alertdialog', { name: TITLE })
      await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus())
      return { user, trigger }
    }

    it('should return focus to the trigger after Cancel', async () => {
      const { user, trigger } = await openFromTrigger()
      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      await waitFor(() => expect(trigger).toHaveFocus())
    })

    it('should return focus to the trigger after Escape', async () => {
      const { user, trigger } = await openFromTrigger()
      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      await waitFor(() => expect(trigger).toHaveFocus())
    })
  })

  describe('reopen', () => {
    it('should render the projected content again after closing and reopening', async () => {
      const { user } = await setup()
      await user.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      await user.click(screen.getByRole('button', { name: 'Open dialog' }))
      await screen.findByRole('alertdialog', { name: TITLE })
      expect(screen.getByRole('textbox', { name: 'Reason' })).toBeVisible()
    })
  })
})
